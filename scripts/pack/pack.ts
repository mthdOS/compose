/**
 * Writes the npm package `@mthd/compose` to `dist/compose`, ready for `npm publish`: the components, styles and
 * typefaces, from `packages/ui` and `packages/fonts`.
 *
 * Inside this repository the packages are `@compose/*`, a scope that belongs to someone else on npm. The version comes
 * from `packages/ui`. Needs the icons built first, which `bun run pack` does. The icon library itself is not published,
 * and neither is its font, Compose Symbols.
 */
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "vite-plus/pack";

const ROOT = path.resolve(import.meta.dirname, "../..");
const UI = path.join(ROOT, "packages/ui");
const FONTS = path.join(ROOT, "packages/fonts");
const SYMBOLS = path.join(ROOT, "packages/symbols");
const REPOSITORY = "git+https://tangled.org/did:plc:57nrhuejz5uszd2t6g4rgh35";

type Manifest = {
  version: string;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
};

const read = (file: string): string => readFileSync(file, "utf8");
const manifest = (folder: string): Manifest =>
  JSON.parse(read(path.join(folder, "package.json"))) as Manifest;
const writeJson = (file: string, value: unknown): void =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** Comments are most of the stylesheets' weight, and Tailwind reads the rest as written. */
const stripComments = (css: string): string =>
  css
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .replaceAll(/\n\s*\n+/g, "\n")
    .trimStart();

/** Deletes the icon files that no component imports: the build leaves an empty one for every icon it dropped. */
function pruneIcons(dist: string): void {
  const icons = path.join(dist, "symbols");
  const kept = new Set<string>();
  const queue = globSync("**/*.{js,d.ts}", { cwd: dist })
    .map((file) => path.join(dist, file))
    .filter((file) => !file.startsWith(icons));
  for (const file of queue) {
    // A leftover import that takes nothing from the index, but would keep every icon's type file.
    writeFileSync(file, read(file).replace(/^import "[^"]*\/symbols\/dist\/index\.js";\n/m, ""));
  }
  for (const file of queue) {
    for (const [, target = ""] of read(file).matchAll(/(?:from|import)\s*\(?"(\.[^"]+)\.js"/g)) {
      const end = file.endsWith(".d.ts") ? ".d.ts" : ".js";
      const next = path.join(path.dirname(file), target + end);
      if (!next.startsWith(icons) || kept.has(next)) continue;
      kept.add(next);
      queue.push(next);
    }
  }
  for (const file of globSync("**/*.{js,d.ts}", { cwd: icons })) {
    if (!kept.has(path.join(icons, file))) rmSync(path.join(icons, file));
  }
}

const out = path.join(ROOT, "dist/compose");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const { version, dependencies, peerDependencies } = manifest(UI);
const external = Object.fromEntries(
  Object.entries(dependencies).filter(([name]) => !name.startsWith("@compose/")),
);

await build({
  config: false,
  cwd: UI,
  root: path.join(UI, "src"),
  entry: ["src/{components,effect,hooks,lib}/*.{ts,tsx}"],
  outDir: path.join(out, "dist"),
  unbundle: true,
  minify: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  logLevel: "error",
  // The few icons the components draw are copied in, because the icon library isn't on npm.
  deps: { alwaysBundle: [/^@compose\/symbols/] },
});

pruneIcons(path.join(out, "dist"));

const barrel = globSync("src/components/*.tsx", { cwd: UI })
  .map((file) => path.basename(file, ".tsx"))
  .toSorted()
  .map((name) => `export * from "./components/${name}.js";\n`)
  .join("");
writeFileSync(path.join(out, "dist/index.js"), barrel);
writeFileSync(path.join(out, "dist/index.d.ts"), barrel);

for (const file of globSync("**/*.css", { cwd: path.join(UI, "src/styles") })) {
  let css = stripComments(read(path.join(UI, "src/styles", file)));
  if (file === "globals.css") {
    css = css.replace("@compose/fonts/css/compose.css", "../fonts/css/compose.css");
    // Tailwind skips node_modules unless a stylesheet names the folder.
    css = css.replace(/((?:@import [^\n]+\n)+)/, `$1@source "../dist";\n`);
  }
  const target = path.join(out, "styles", file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, css);
}

// The TTFs are for desktop apps. The web needs only the WOFF2 files.
cpSync(path.join(FONTS, "css"), path.join(out, "fonts/css"), { recursive: true });
rmSync(path.join(out, "fonts/css/symbols.css"));
const fontsCss = path.join(out, "fonts/css/compose.css");
writeFileSync(fontsCss, read(fontsCss).replace(/@import "\.\/symbols\.css";\n+/, ""));
for (const file of globSync("fonts/**/*.woff2", { cwd: FONTS })) {
  if (file.includes("ComposeSymbols")) continue;
  cpSync(path.join(FONTS, file), path.join(out, "fonts", file));
}
cpSync(path.join(FONTS, "LICENSE"), path.join(out, "fonts/LICENSE"));
cpSync(path.join(import.meta.dirname, "compose.md"), path.join(out, "README.md"));
cpSync(path.join(UI, "LICENSE"), path.join(out, "LICENSE"));
// The icons copied into the components keep their own license.
cpSync(path.join(SYMBOLS, "LICENSE.md"), path.join(out, "LICENSE-ICONS.md"));

const module = (file: string) => ({
  types: `./dist/${file}.d.ts`,
  default: `./dist/${file}.js`,
});
writeJson(path.join(out, "package.json"), {
  name: "@mthd/compose",
  version,
  description:
    "Compose, the design system of Method Computer: React components for Tailwind CSS 4.",
  keywords: ["base-ui", "components", "design-system", "react", "tailwindcss", "ui"],
  homepage: "https://compose.method.computer",
  license: "MIT",
  repository: { type: "git", url: REPOSITORY, directory: "packages/ui" },
  type: "module",
  sideEffects: ["*.css"],
  exports: {
    ".": module("index"),
    "./styles.css": "./styles/globals.css",
    "./styles/*": "./styles/*",
    "./fonts/*": "./fonts/*",
    "./effect/*": module("effect/*"),
    "./hooks/*": module("hooks/*"),
    "./lib/*": module("lib/*"),
    "./package.json": "./package.json",
    "./*": module("components/*"),
  },
  dependencies: external,
  peerDependencies,
  publishConfig: { access: "public" },
});
