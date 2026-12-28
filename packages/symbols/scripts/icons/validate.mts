// Validates the icons-svg/ tree before the build. Exits 1 on any error.
//
// The first half guards the package: slugs, component names, and a line icon
// behind every filled one. The second half guards the drawing rules in
// DESIGN.md, so the set still looks like one hand drew it after the next icon:
//   - a 24×24 grid, painted with currentColor only
//   - line icons drawn with one live pen: 2 units, round caps, round joins
//   - filled icons drawn as solids, the same size as their line icon
//   - at least 1 unit of clear space inside every edge of the grid
//   - no more than MAX_ICONS files
//
// Usage: node scripts/icons/validate.mts

import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = path.join(import.meta.dirname, "../..");
const SVG_DIR = path.join(ROOT, "icons-svg");

const SLUG_RE = /^[a-z][a-z0-9-]*$/;
const FILLED_SUFFIX = "-filled";
const MAX_ICONS = 840;

const GRID = 24;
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

/** Everything wrong with how one icon is painted. */
function paintErrors(svg: string, filled: boolean): string[] {
  const errors: string[] = [];
  if (!svg.includes(`viewBox="0 0 ${GRID} ${GRID}"`)) {
    errors.push(`viewBox must be 0 0 ${GRID} ${GRID}`);
  }
  for (const [, tag, raw] of svg.matchAll(ELEMENT_RE)) {
    const attrs = Object.fromEntries(
      [...raw.matchAll(ATTR_RE)].map(([, key, value]) => [key, value]),
    );
    const paints = [attrs.stroke, attrs.fill].filter((paint) => paint && paint !== "none");
    if (paints.length !== 1 || paints[0] !== "currentColor") {
      errors.push(`<${tag}> must have one paint, currentColor, as its stroke or its fill`);
    }
    if (!attrs.stroke) {
      continue;
    }
    if (filled) {
      errors.push("a filled icon must be solid, with no strokes");
    }
    if (attrs["stroke-width"] !== "2") {
      errors.push(`stroke-width is ${attrs["stroke-width"] ?? "missing"}, expected 2`);
    }
    // A faint track has no ends to cap.
    if (
      !attrs["stroke-opacity"] &&
      (attrs["stroke-linecap"] !== "round" || attrs["stroke-linejoin"] !== "round")
    ) {
      errors.push("strokes need round caps and round joins");
    }
  }
  return errors;
}

async function inkBox(svg: string): Promise<Box | null> {
  const size = GRID * SCALE;
  const { data, info } = await sharp(Buffer.from(svg.replaceAll("currentColor", "#000")), {
    density: 72 * SCALE,
  })
    .resize(size, size)
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });

  let [left, top, right, bottom] = [size, size, -1, -1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * info.channels] > 127) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return right < 0 ? null : [left / SCALE, top / SCALE, (right + 1) / SCALE, (bottom + 1) / SCALE];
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
      if (filled && !slugSet.has(slug.slice(0, -FILLED_SUFFIX.length))) {
        errors.push(`${slug}: a filled icon needs its line icon.`);
      }

      const svg = fs.readFileSync(path.join(SVG_DIR, `${slug}.svg`), "utf-8");
      for (const error of new Set(paintErrors(svg, filled))) {
        errors.push(`${slug}: ${error}.`);
      }

      const box = await inkBox(svg);
      if (!box) {
        errors.push(`${slug}: draws nothing.`);
        return;
      }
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
