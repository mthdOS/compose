# Repo Conventions

## Structure

- `packages/symbols`: the icon package, `@compose/symbols`

## Root Commands

```bash
bun install
bun run build
bun run check        # format and lint (Oxfmt, Oxlint)
bun run check:types
bun run validate     # icon SVGs and metadata
```

## Versioning

- User-facing changes to `packages/symbols` need a changeset (`bun run changeset`)
- The package is private; there is no publish step, and it is not on npm

## Implementation Notes

- `packages/symbols/scripts/build.mts` generates support files, icon components, aliases and `dynamicIconImports`; `vp pack` compiles them
- Base package guidance on exports and built output, not `src/*` paths
