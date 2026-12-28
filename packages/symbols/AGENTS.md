# @compose/symbols

React icon components generated from `icons-svg/` and `icons-data/`. Run these from this directory.

## Commands

- `bun run build`: regenerates `src/` from `icons-svg/`, appends Lucide aliases, compiles `dist/` with `vp pack`
- `bun run check:types`: `tsc` over `src/` and the build scripts (build first)
- `bun run validate`: checks every SVG's slug, filled sibling and `viewBox`, and the `icons-data/` metadata
- `bun run verify:lucide-mapping`: dry-run scoring of Lucide-name pairs against `scripts/lucide/mapping.ts`; `--apply` rewrites it
- `bun run audit`: needs a sibling checkout of `mblode/iconsmith-internal`

## Boundary

- Exports: `.` (all icons and Lucide aliases), `./icons/*` (one default export per icon), `./dynamic` (`DynamicIcon`), `./dynamicIconImports`
- No runtime dependencies, only a `react` peer dependency
- `src/` and `dist/` are generated and gitignored: edit `icons-svg/`, `icons-data/` or `scripts/` instead

## Cohorts

`icons-data/_cohorts.json` lists icons that swap for each other in one UI slot (toggle states, status sets), so they can be checked for a shared bounding box. Keys prefixed `solo:` state that an icon sharing a name prefix is not in the family.
