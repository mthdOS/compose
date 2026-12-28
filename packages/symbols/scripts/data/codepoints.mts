// Gives every line icon a Unicode codepoint in icons-data/_codepoints.json.
//
// A codepoint is a promise: text that holds one must keep drawing the same icon.
// So the file is append-only. A new icon takes the next free value, and an icon
// that leaves the set keeps its entry so the value is never handed out again.
//
// Line icons run up from U+F5000 in plane 15's private use area. A filled icon
// is its line icon plus FILLED_OFFSET, so it has no entry of its own.
//
// Usage: node scripts/data/codepoints.mts

import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "../..");
const FILE = path.join(ROOT, "icons-data", "_codepoints.json");

const parsed = JSON.parse(fs.readFileSync(FILE, "utf-8")) as {
  description: string;
  first: string;
  filledOffset: string;
  icons: Record<string, string>;
};

const slugs = fs
  .readdirSync(path.join(ROOT, "icons-svg"))
  .filter((file) => file.endsWith(".svg") && !file.endsWith("-filled.svg"))
  .map((file) => path.basename(file, ".svg"))
  .toSorted();

let next = Math.max(
  Number.parseInt(parsed.first, 16) - 1,
  ...Object.values(parsed.icons).map((hex) => Number.parseInt(hex, 16)),
);
let added = 0;
for (const slug of slugs) {
  if (!(slug in parsed.icons)) {
    next += 1;
    parsed.icons[slug] = next.toString(16).toUpperCase();
    added += 1;
  }
}

fs.writeFileSync(FILE, `${JSON.stringify(parsed, null, 2)}\n`);
console.log(`${added} codepoint(s) added, ${Object.keys(parsed.icons).length} in total.`);
