/**
 * Writes the npm package `@mthd/symbols` to `dist/symbols`, ready for `npm publish`: the icons as React components and
 * as the font Compose Symbols, from `packages/symbols` and `packages/fonts`.
 *
 * Inside this repository the package is `@compose/symbols`, a scope that belongs to someone else on npm. The version
 * and the entry points come from `packages/symbols`. Needs the icons built first, which `bun run pack` does.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SYMBOLS = path.join(ROOT, "packages/symbols");
const FONT = path.join(ROOT, "packages/fonts/fonts/ComposeSymbols");
const WEBFONT = "ComposeSymbols-Variable.woff2";
const DESKTOP_FONT = "ComposeSymbols[wght].ttf";

type Manifest = {
  version: string;
  exports: Record<string, unknown>;
  peerDependencies: Record<string, string>;
};

const { version, exports, peerDependencies } = JSON.parse(
  readFileSync(path.join(SYMBOLS, "package.json"), "utf8"),
) as Manifest;

const out = path.join(ROOT, "dist/symbols");
rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "fonts"), { recursive: true });

cpSync(path.join(SYMBOLS, "dist"), path.join(out, "dist"), { recursive: true });
cpSync(path.join(FONT, "webfonts", WEBFONT), path.join(out, "fonts", WEBFONT));
cpSync(path.join(FONT, "variable", DESKTOP_FONT), path.join(out, "fonts", DESKTOP_FONT));
cpSync(path.join(SYMBOLS, "LICENSE.md"), path.join(out, "LICENSE.md"));
cpSync(path.join(import.meta.dirname, "symbols.md"), path.join(out, "README.md"));

// The stylesheet without the parts for Compose's text fonts, which this package doesn't have.
const css = readFileSync(path.join(FONT, "../../css/symbols.css"), "utf8")
  .replace(/^\/\*[^]*?\*\/\n/, "")
  .replaceAll(/(?:\/\*[^*]*\*\/\n)?@font-face \{[^}]*"Compose (?:Sans|Serif|Mono)"[^}]*\}\n+/g, "")
  .replaceAll("../fonts/ComposeSymbols/webfonts/", "./fonts/")
  .replaceAll("@compose/symbols", "@mthd/symbols");
writeFileSync(path.join(out, "styles.css"), css);

const manifest = {
  name: "@mthd/symbols",
  version,
  description: "Compose Symbols: 835 icons as React components and as a variable font.",
  keywords: ["font", "icons", "lucide", "react", "svg", "symbols", "unicode", "variable-font"],
  homepage: "https://compose.method.computer/symbols",
  license: "MIT",
  repository: {
    type: "git",
    url: "git+https://tangled.org/did:plc:57nrhuejz5uszd2t6g4rgh35",
    directory: "packages/symbols",
  },
  type: "module",
  sideEffects: ["*.css"],
  exports: {
    ...exports,
    "./styles.css": "./styles.css",
    "./fonts/*": "./fonts/*",
    "./package.json": "./package.json",
  },
  peerDependencies,
  publishConfig: { access: "public" },
};
writeFileSync(path.join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
