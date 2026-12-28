# Repo Conventions

## Structure

- `packages/symbols`: the icon package, `@compose/symbols`
- `packages/symbols/DESIGN.md`: how icons are chosen and drawn
- `packages/symbols/icons-data`: `_needs.json` (why each icon is in the set), `_concepts.json` (the icon for an idea), `_successors.json` (what replaced an old name), `_codepoints.json` (characters, never reused)
- `packages/fonts/fonts/ComposeSymbols`: the icon font, generated and committed

## Root Commands

```bash
bun install
bun run build
bun run check        # format and lint (Oxfmt, Oxlint)
bun run check:types
bun run validate     # icon SVGs, metadata, and that the icon font matches them
bun run build:symbols-font  # the icon font, after any change to an icon (needs uv)
bun run stageshow    # every icon, at /symbols.html
```

## Versioning

- User-facing changes to `packages/symbols` need a changeset (`bun run changeset`)
- The package goes to npm as `@mthd/symbols`. `RELEASING.md` has the steps, and `bun run pack` writes it to `dist/symbols`

## Implementation Notes

- `packages/symbols/scripts/build.mts` generates support files, icon components, aliases, `unicode`, `dynamicIconImports` and `codepoints`; `vp pack` compiles them
- Base package guidance on exports and built output, not `src/*` paths
