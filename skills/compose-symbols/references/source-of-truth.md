# Source Of Truth

Use this file when repo docs, examples, or habits disagree.

## Precedence

1. Public package implementation: `packages/symbols/package.json`, `packages/symbols/scripts/build.mts`, `packages/symbols/src/all-icons.ts`, `packages/symbols/dist/*`
2. Repo conventions: `AGENTS.md`
3. READMEs: `packages/symbols/README.md`, `README.md`

## Current Drift And Known Pitfalls

- `DynamicIcon` names should be validated against the generated import map, which uses export keys such as `Search`, `SearchIcon`, or `AirplaneIcon`
- Individual `@compose/symbols/icons/*` subpaths export a default component, not named exports
- Not every icon has a suffix-free Lucide alias; verify the root export or mapping before using one in docs examples

## Defaults

- If a README conflicts with generated output, prefer the generated output
- If docs snippets conflict with `package.json` exports, prefer the exported public subpaths
- If Lucide compatibility claims drift, prefer `scripts/lucide/mapping.ts` and the generated wrapper logic over marketing copy
