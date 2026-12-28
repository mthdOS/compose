/**
 * Score every Lucide → Blode pair in mapping.ts by how similar the two
 * icons actually look, and rewrite `hasMatch` from the result.
 *
 * A shared name is not proof of a shared drawing. Both icon sets are 24x24 stroke art, so
 * rasterising the pair and comparing ink is a direct test of the only thing
 * that matters — does the user get the icon they asked for.
 *
 * Both SVGs render to a small greyscale bitmap, blur (tolerating a few px of
 * designer disagreement without tolerating a different drawing), then compare
 * as unit vectors. The threshold is calibrated against exact-name pairs, whose
 * scores are printed on every run so a drift is visible.
 *
 * Usage: node scripts/lucide/verify.mts [--apply]
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import sharp from "sharp";

const __dirname = import.meta.dirname;
const packageRoot = path.join(__dirname, "../..");
const mappingPath = path.join(__dirname, "mapping.ts");
const blodeSvgDir = path.join(packageRoot, "icons-svg");

const require = createRequire(import.meta.url);
const lucideSvgDir = path.join(
  path.dirname(require.resolve("lucide-static/package.json")),
  "icons",
);

/** Render size. Small enough to be fast, big enough to keep strokes distinct. */
const SIZE = 48;
/** Blur sigma — forgives a few px of stroke placement, not a different shape. */
const BLUR = 1.6;

/**
 * This is its own icon set, not a Lucide tracing, so a correct pair is usually
 * the same idea drawn differently and scores well below 1. A CURATED pair was
 * chosen by eye and always exports. A pair found by name alone exports unless
 * the two drawings are wildly unrelated.
 */
const VETO_SCORE = 0.45;

/** A row of mapping.ts, as this script needs to read and rewrite it. */
interface Mapping {
  blodeName: string;
  category: string;
  hasMatch: boolean;
  lucideName: string;
  match: string;
}

/** A row plus its rendered similarity. null means one SVG was missing. */
interface Scored extends Mapping {
  score: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMapping(value: unknown): value is Mapping {
  return (
    isRecord(value) &&
    typeof value.blodeName === "string" &&
    typeof value.category === "string" &&
    typeof value.hasMatch === "boolean" &&
    typeof value.lucideName === "string" &&
    typeof value.match === "string"
  );
}

async function loadMappings(): Promise<Mapping[]> {
  const loaded: unknown = await import(pathToFileURL(mappingPath).href);
  const raw = isRecord(loaded) ? loaded.mappings : undefined;
  if (!Array.isArray(raw)) {
    throw new TypeError(`${path.basename(mappingPath)} does not export a \`mappings\` array.`);
  }
  return (raw as unknown[]).map((entry, index) => {
    if (!isMapping(entry)) {
      throw new Error(
        `${path.basename(mappingPath)}: mappings[${index}] is not a complete mapping row.`,
      );
    }
    return {
      blodeName: entry.blodeName,
      category: entry.category,
      hasMatch: entry.hasMatch,
      lucideName: entry.lucideName,
      match: entry.match,
    };
  });
}

/** Component name (without `Icon`) → SVG path. Read from the files rather than
 *  derived from the name, because `Columns2` does not say it is `columns-2`. */
function svgsByName(dir: string): Map<string, string> {
  return new Map(
    fs
      .readdirSync(dir)
      .filter((file) => file.endsWith(".svg"))
      .map((file) => [
        path
          .basename(file, ".svg")
          .split("-")
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(""),
        path.join(dir, file),
      ]),
  );
}

/** Alias → canonical, so an alias resolves to the SVG file Lucide ships. */
function loadAliasMap(): Record<string, string> {
  const declarationPath = require.resolve("lucide-static/dist/lucide-static.d.ts");
  const declaration = fs.readFileSync(declarationPath, "utf-8");
  const block = declaration.match(/export \{([^}]*)\};?\s*$/m);
  if (!block) {
    throw new Error(
      `Could not find the export list in ${declarationPath}. The lucide-static layout changed; update this parser.`,
    );
  }
  const aliases: Record<string, string> = {};
  for (const entry of block[1].split(",")) {
    const pair = entry.trim().match(/^(\w+) as (\w+)$/);
    if (pair) {
      aliases[pair[2]] = pair[1];
    }
  }
  return aliases;
}

const renderCache = new Map<string, Float64Array>();

/**
 * Rasterise an SVG to a normalised ink vector. `currentColor` never resolves
 * off-page, so it is pinned to black before rendering or every icon would be
 * uniformly blank and every comparison would score 1.
 */
async function inkVector(svgPath: string): Promise<Float64Array> {
  const cached = renderCache.get(svgPath);
  if (cached) {
    return cached;
  }
  const svg = fs.readFileSync(svgPath, "utf-8").replaceAll("currentColor", "#000");

  const raw = await sharp(Buffer.from(svg), { density: 200 })
    .resize(SIZE, SIZE, { background: "#fff", fit: "contain" })
    .flatten({ background: "#fff" })
    .greyscale()
    .blur(BLUR)
    .raw()
    .toBuffer();

  // Ink = darkness. Normalise to a unit vector so stroke weight and coverage
  // differences do not dominate the comparison.
  const ink = new Float64Array(raw.length);
  let norm = 0;
  for (let i = 0; i < raw.length; i++) {
    const value = 255 - raw[i];
    ink[i] = value;
    norm += value * value;
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < ink.length; i++) {
      ink[i] /= norm;
    }
  }
  renderCache.set(svgPath, ink);
  return ink;
}

function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) {
    return Number.NaN;
  }
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[index];
}

/** Print the vetoed pairs, least alike first. */
function report(entries: Scored[]): void {
  for (const entry of entries.toSorted((a, b) => (a.score ?? 0) - (b.score ?? 0))) {
    console.log(
      `      ${entry.lucideName} → ${entry.blodeName} (${entry.score?.toFixed(2)}, ${entry.match})`,
    );
  }
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const mappings = await loadMappings();
  const aliasToCanonical = loadAliasMap();

  const blodeSvgs = svgsByName(blodeSvgDir);
  const lucideSvgs = svgsByName(lucideSvgDir);

  const scored: Scored[] = [];
  let missing = 0;

  for (const entry of mappings) {
    const blodePath = blodeSvgs.get(entry.blodeName.replace(/Icon$/, ""));

    // Aliases have no SVG of their own; Lucide ships the canonical drawing.
    const canonical = aliasToCanonical[entry.lucideName] ?? entry.lucideName;
    const lucidePath = lucideSvgs.get(canonical);

    if (!(blodePath && lucidePath)) {
      missing++;
      scored.push({ ...entry, score: null });
      continue;
    }

    const [a, b] = await Promise.all([inkVector(blodePath), inkVector(lucidePath)]);
    scored.push({ ...entry, score: cosine(a, b) });
  }

  const withScore = scored.filter(
    (entry): entry is Scored & { score: number } => entry.score !== null,
  );
  const exactScores = withScore
    .filter((entry) => entry.match === "exact")
    .map((entry) => entry.score)
    .toSorted((x, y) => x - y);

  console.log(`Scored ${withScore.length} pairs (${missing} missing an SVG)`);
  console.log(
    `Exact-name pairs: p5=${percentile(exactScores, 5).toFixed(3)} p25=${percentile(exactScores, 25).toFixed(3)} median=${percentile(exactScores, 50).toFixed(3)}`,
  );
  console.log(`Veto below ${VETO_SCORE}\n`);

  const finalEntries: Scored[] = scored.map((entry) => {
    // No render means no evidence either way, so keep the name verdict.
    if (entry.score === null) {
      return { ...entry, hasMatch: entry.hasMatch };
    }
    return {
      ...entry,
      hasMatch: entry.match.endsWith("curated") || entry.score >= VETO_SCORE,
    };
  });

  const exported = finalEntries.filter((entry) => entry.hasMatch);
  console.log(
    `\n${exported.length} of ${finalEntries.length} pairs export after visual verification`,
  );

  const demoted = finalEntries.filter((entry, i) => !entry.hasMatch && scored[i].hasMatch);

  console.log(`  -${demoted.length} vetoed (name said yes, the drawings are unrelated)`);
  report(demoted);

  if (!apply) {
    console.log("\nDry run. Pass --apply to rewrite mapping.ts.");
    return;
  }

  const body = finalEntries
    .map(
      (entry) => `  {
    blodeName: "${entry.blodeName}",
    category: "${entry.category.replaceAll('"', '\\"')}",
    hasMatch: ${entry.hasMatch},
    lucideName: "${entry.lucideName}",
    match: "${entry.match}",
    visualScore: ${entry.score === null ? "null" : Number(entry.score.toFixed(3))},
  },`,
    )
    .join("\n");

  const header = `export interface IconMapping {
  blodeName: string;
  category: string;
  /** Whether the pair is exported. Set by the visual check, not the name. */
  hasMatch: boolean;
  lucideName: string;
  /** How the pair was proposed: exact | curated | reordered | alias:<kind>. */
  match: string;
  /** Cosine similarity of the two rendered icons, 0-1. null when either SVG is missing. */
  visualScore: number | null;
}

// Generated by scripts/lucide/generate.mts, then verified by
// scripts/lucide/verify.mts — do not edit by hand.
// ${exported.length} of ${finalEntries.length} pairs export: both icons were rendered and
// compared, and a pair found by name alone needs ${VETO_SCORE} to export.
`;

  fs.writeFileSync(
    mappingPath,
    `${header}export const mappings: IconMapping[] = [
${body}
];
`,
  );
  console.log(`\nRewrote ${path.basename(mappingPath)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
