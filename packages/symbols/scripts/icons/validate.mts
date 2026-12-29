// Validates the icons-svg/ tree before the build. Exits 1 on any error.
//
// The first half guards the package: slugs with no size, weight or leftover
// number in them, component names, and a line icon behind every filled one. The second half guards the drawing rules in
// DESIGN.md, so the set still looks like one hand drew it after the next icon:
//   - a 24×24 grid, painted with currentColor only
//   - line icons drawn with one live pen: 2 units, or 2.5 or 3 for waves with
//     nothing around them, round caps, round joins
//   - filled icons drawn as solids, the same size as their line icon
//   - at least 1 unit of clear space inside every edge of the grid
//   - no two icons that look the same, a line icon and its filled one included
//   - straight lines and arcs that meet exactly, with no spare points (geometry.mts)
//   - no more than MAX_ICONS files
//
// Usage: node scripts/icons/validate.mts

import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { geometryErrors } from "./geometry.mts";

const ROOT = path.join(import.meta.dirname, "../..");
const SVG_DIR = path.join(ROOT, "icons-svg");

const SLUG_RE = /^[a-z][a-z0-9-]*$/;
const FILLED_SUFFIX = "-filled";
const MAX_ICONS = 840;

/** `size` and `weight` are props, so no name says one, and `bell-2` asks where `bell` is. A number stays where it is
 *  what the icon shows, and `scissors` or `text-size` are not sizes of an icon. */
const SIZED_NAME_RE =
  /-(?:small|medium|large|big|wide|narrow|thin|heavy|simple|classic|soft|\d)(?:-|$)/;
const COUNTED = new Set(["columns-3"]);

/** Pen widths on the grid. The heavier two are for waves with nothing around them, which look lighter than a shape. */
const PENS = new Set(["2", "2.5", "3"]);

const GRID = 24;
/** The least ink, in square grid units, that has to differ between two icons, or a line icon and its filled one. */
const MIN_DIFFERENCE = 2;
/** Pixels per grid unit when an icon is rendered to be measured. */
const SCALE = 8;
/** Clear space the grid keeps, less half a pixel of antialiasing. */
const MARGIN = 1 - 0.5 / SCALE;
/** How far a filled icon's edges may sit from its line icon's. A line that ends
 *  in the open has a round cap, which a solid edge does not. */
const TOGGLE_TOLERANCE = 1 + 0.5 / SCALE;

const ELEMENT_RE = /<(path|circle|rect|line|ellipse|polyline|polygon)\b([^>]*?)\/?>/g;
const ATTR_RE = /([a-z-]+)="([^"]*)"/g;

/** Ink bounds in grid units: left, top, right, bottom. */
type Box = [number, number, number, number];

function toComponentName(slug: string): string {
  return `${slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")}Icon`;
}

/** Everything wrong with how one icon is painted and drawn. */
function drawingErrors(slug: string, svg: string): string[] {
  const filled = slug.endsWith(FILLED_SUFFIX);
  const errors: string[] = [];
  if (!svg.includes(`viewBox="0 0 ${GRID} ${GRID}"`)) {
    errors.push(`viewBox must be 0 0 ${GRID} ${GRID}`);
  }
  const pens = new Set<string>();
  const strokes: string[] = [];
  const solids: string[] = [];
  for (const [, tag, raw] of svg.matchAll(ELEMENT_RE)) {
    const attrs = Object.fromEntries(
      [...raw.matchAll(ATTR_RE)].map(([, key, value]) => [key, value]),
    );
    const paints = [attrs.stroke, attrs.fill].filter((paint) => paint && paint !== "none");
    if (paints.length !== 1 || paints[0] !== "currentColor") {
      errors.push(`<${tag}> must have one paint, currentColor, as its stroke or its fill`);
    }
    if (tag !== "path") {
      errors.push(`<${tag}> must be a <path>`);
      continue;
    }
    (attrs.stroke ? strokes : solids).push(attrs.d ?? "");
    if (!attrs.stroke) {
      continue;
    }
    if (filled) {
      errors.push("a filled icon must be solid, with no strokes");
    }
    pens.add(attrs["stroke-width"] ?? "missing");
    if (attrs["stroke-linecap"] !== "round" || attrs["stroke-linejoin"] !== "round") {
      errors.push("strokes need round caps and round joins");
    }
  }
  if (pens.size > 1 || [...pens].some((pen) => !PENS.has(pen))) {
    errors.push(
      `stroke-width is ${[...pens].join(" and ")}, expected one of ${[...PENS].join(", ")}`,
    );
  }
  return [...errors, ...geometryErrors(slug, strokes, solids)];
}

/** The ink of each half unit of the grid, 0 to 1. */
type Cells = Float32Array;

async function measure(svg: string): Promise<{ box: Box; cells: Cells } | null> {
  const size = GRID * SCALE;
  const { data, info } = await sharp(Buffer.from(svg.replaceAll("currentColor", "#000")), {
    density: 72 * SCALE,
  })
    .resize(size, size)
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cells = new Float32Array(GRID * 2 * (GRID * 2));
  const cell = SCALE / 2;
  let [left, top, right, bottom] = [size, size, -1, -1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ink = data[(y * size + x) * info.channels];
      cells[Math.floor(y / cell) * GRID * 2 + Math.floor(x / cell)] += ink / 255 / cell ** 2;
      if (ink > 127) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) {
    return null;
  }
  return { box: [left / SCALE, top / SCALE, (right + 1) / SCALE, (bottom + 1) / SCALE], cells };
}

/** Pairs of icons that draw the same thing, for all anyone can see. */
function twins(drawings: Map<string, Cells>): string[] {
  const all = [...drawings];
  const errors: string[] = [];
  for (const [i, [slug, cells]] of all.entries()) {
    for (const [other, others] of all.slice(i + 1)) {
      let difference = 0;
      for (let at = 0; at < cells.length && difference < MIN_DIFFERENCE * 4; at++) {
        difference += Math.abs(cells[at] - others[at]);
      }
      if (difference < MIN_DIFFERENCE * 4) {
        errors.push(
          `${slug} and ${other} look the same (${(difference / 4).toFixed(1)} units differ).`,
        );
      }
    }
  }
  return errors;
}

async function main(): Promise<void> {
  const slugs = fs
    .readdirSync(SVG_DIR)
    .filter((file) => file.endsWith(".svg"))
    .map((file) => path.basename(file, ".svg"));
  const slugSet = new Set(slugs);
  const errors: string[] = [];
  const componentToSlugs = new Map<string, string[]>();
  const boxes = new Map<string, Box>();
  const drawings = new Map<string, Cells>();

  if (slugs.length > MAX_ICONS) {
    errors.push(
      `${slugs.length} icons, over the ceiling of ${MAX_ICONS}: a new icon has to replace one.`,
    );
  }

  await Promise.all(
    slugs.map(async (slug) => {
      const filled = slug.endsWith(FILLED_SUFFIX);
      const component = toComponentName(slug);
      componentToSlugs.set(component, [...(componentToSlugs.get(component) ?? []), slug]);

      if (!SLUG_RE.test(slug)) {
        errors.push(`${slug}: invalid slug (must match ${SLUG_RE}).`);
      }
      if (SIZED_NAME_RE.test(slug) && !COUNTED.has(slug)) {
        errors.push(`${slug}: a name says no size, weight or version.`);
      }
      if (filled && !slugSet.has(slug.slice(0, -FILLED_SUFFIX.length))) {
        errors.push(`${slug}: a filled icon needs its line icon.`);
      }

      const svg = fs.readFileSync(path.join(SVG_DIR, `${slug}.svg`), "utf-8");
      for (const error of new Set(drawingErrors(slug, svg))) {
        errors.push(`${slug}: ${error}.`);
      }

      const measured = await measure(svg);
      if (!measured) {
        errors.push(`${slug}: draws nothing.`);
        return;
      }
      const { box } = measured;
      drawings.set(slug, measured.cells);
      boxes.set(slug, box);
      if (Math.min(box[0], box[1], GRID - box[2], GRID - box[3]) < MARGIN) {
        errors.push(
          `${slug}: ink reaches ${box.map((edge) => edge.toFixed(1)).join(" ")}; keep it within 1 and ${GRID - 1}.`,
        );
      }
    }),
  );

  for (const [slug, box] of boxes) {
    const line = slug.endsWith(FILLED_SUFFIX) && boxes.get(slug.slice(0, -FILLED_SUFFIX.length));
    if (line && box.some((edge, i) => Math.abs(edge - line[i]) > TOGGLE_TOLERANCE)) {
      errors.push(
        `${slug}: not the size of its line icon, so toggling them makes it jump (${box.join(" ")} against ${line.join(" ")}).`,
      );
    }
  }

  errors.push(...twins(drawings));

  for (const [component, owners] of componentToSlugs) {
    if (owners.length > 1) {
      errors.push(`Component-name collision "${component}" from: ${owners.join(", ")}`);
    }
  }

  if (errors.length) {
    console.error(`\nValidate FAILED: ${errors.length} error(s):`);
    for (const error of errors.toSorted().slice(0, 50)) {
      console.error(`  ✗ ${error}`);
    }
    process.exit(1);
  }
  const filledCount = slugs.filter((slug) => slug.endsWith(FILLED_SUFFIX)).length;
  console.log(
    `Validate OK: ${slugs.length - filledCount} line icons, ${filledCount} filled, ceiling ${MAX_ICONS}.`,
  );
}

await main();
