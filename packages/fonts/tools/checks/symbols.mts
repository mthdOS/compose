/** Fails when the icons changed after Compose Symbols was built. Needs no Python, so CI can run it. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const fonts = join(import.meta.dirname, "../..");
const symbols = join(fonts, "../symbols");

const files = [
  ...readdirSync(join(symbols, "icons-svg"))
    .filter((name) => name.endsWith(".svg"))
    .sort()
    .map((name) => join(symbols, "icons-svg", name)),
  join(symbols, "icons-data/_codepoints.json"),
];

// The same digest tools/steps/symbols.py writes: name, NUL, contents, NUL for each file.
const digest = createHash("sha256");
for (const file of files) {
  digest
    .update(`${basename(file)}\0`)
    .update(readFileSync(file))
    .update("\0");
}

const built = readFileSync(join(fonts, "fonts/ComposeSymbols/icons.sha256"), "utf8").trim();
if (digest.digest("hex") !== built) {
  console.error(
    "Compose Symbols is older than the icons. Run `bun run build:symbols-font` and commit packages/fonts.",
  );
  process.exit(1);
}
console.log(`Compose Symbols matches the ${files.length - 1} icons.`);
