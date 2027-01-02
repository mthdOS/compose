# @compose/symbols

React icon components generated from `icons-svg/` and `icons-data/`. Run these from this directory.

## Commands

- `bun run build`: regenerates `src/` from `icons-svg/`, appends Lucide aliases, compiles `dist/` with `vp pack`
- `bun run check:types`: `tsc` over `src/` and the build scripts (build first)
- `bun run validate`: checks every SVG's name, pen, colour, points, margins and filled sibling, the limit of 840 files, and the `icons-data/` metadata
- `bun run codepoints`: gives new icons their Unicode characters
- `node scripts/lucide/generate.mts`: pairs Lucide names with icons, from the hand-picked `CURATED` table, then equal names. Run it after adding or renaming an icon, then the next command with `--apply`
- `bun run verify:lucide-mapping`: dry-run scoring of those pairs against `scripts/lucide/mapping.ts`; `--apply` rewrites it
- `bun run audit`: needs a sibling checkout of `mblode/iconsmith-internal`, and `FORGE` set to the command that runs it

## Boundary

- Exports: `.` (all icons and Lucide aliases, as SVGs), `./unicode` (the same names as characters of the font, which is what `packages/ui` and the sites use), `./icons/*` (one default export per icon), `./dynamic` (`DynamicIcon`), `./dynamicIconImports`, `./codepoints` (each icon's Unicode character)
- No runtime dependencies, only a `react` peer dependency
- On npm as `@mthd/symbols`, made by `scripts/pack/symbols.ts`. A name or character that was published stays, so renaming or removing an icon is a breaking change: a `minor` changeset while the version is below 1.0, and a `major` one after that
- `src/` and `dist/` are generated and gitignored: edit `icons-svg/`, `icons-data/` or `scripts/` instead

## Drawing

Read [DESIGN.md](DESIGN.md) before you add or change an icon. Its last section has the steps. After any change in `icons-svg/`, run `bun run build:symbols-font` from the root (needs `uv`) and commit `packages/fonts`; `bun run validate` at the root fails until you do.

## Data

| File in `icons-data/` | Holds                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `<name>.json`         | Category and search words of one icon                                                           |
| `_needs.json`         | Why each icon is here: the need it answers, and the products that have it                       |
| `_concepts.json`      | The one icon for each concept                                                                   |
| `_categories.json`    | The categories, in order                                                                        |
| `_codepoints.json`    | The Unicode character of each icon. Append-only: written by `bun run codepoints`, never by hand |
| `_successors.json`    | Blode Icons names that aren't here, and the icon that takes their place                         |
| `_cohorts.json`       | See below                                                                                       |

## Cohorts

`icons-data/_cohorts.json` lists icons that swap for each other in one UI slot (toggle states, status sets), so they can be checked for a shared bounding box. Keys prefixed `solo:` state that an icon sharing a name prefix is not in the family.
