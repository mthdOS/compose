# API Surface

## Public Entrypoints

On npm the same entrypoints start with `@mthd/symbols`, which also has `/styles.css` and `/fonts/*`.

- `@compose/symbols/unicode` Exports the same names as the root, each drawn as a character of the Compose Symbols font, and the `GlyphProps` and `GlyphIcon` types.
- `@compose/symbols` Exports the full icon library as named components with the `Icon` suffix, Lucide-compatible aliases from the mapping file, and the `LucideProps` and `LucideIcon` types.
- `@compose/symbols/icons/<kebab-name>` Exports a single icon component as the default export for that file.
- `@compose/symbols/dynamic` Exports `DynamicIcon` for client-side lazy loading by export name.
- `@compose/symbols/dynamicIconImports` Exports the generated import map keyed by root export names.
- `@compose/symbols/codepoints` Exports `codepoints`, the Unicode number of each icon in the Compose Symbols font, keyed by kebab-case name. `String.fromCodePoint` turns one into a character.

## Naming Rules

- Full-library exports use PascalCase with the `Icon` suffix, for example `SearchIcon`, `AirplaneIcon`, or `ChevronDownIcon`.
- Lucide-compatible aliases come from `packages/symbols/scripts/lucide/mapping.ts` and omit the suffix, for example `Search` or `ChevronDown`.
- `DynamicIcon` names come from the keys in `dynamicIconImports`, so both mapped aliases and full `*Icon` names can appear there.
- Individual icon file paths are kebab-case, for example `@compose/symbols/icons/airplane`.

## Public API Files To Check

When validating or changing the API, inspect these files first:

- `packages/symbols/package.json` for exported subpaths
- `packages/symbols/scripts/build.mts` for generated wrappers and dynamic import behavior
- `packages/symbols/src/all-icons.ts` or `packages/symbols/dist/all-icons.d.ts` for actual root exports
- `packages/symbols/dist/dynamicIconImports.js` for real dynamic keys

## Canonical Import Shapes

```tsx
import { SearchIcon } from "@compose/symbols/unicode";
import { SearchIcon as SearchSvg, type LucideProps } from "@compose/symbols";
import { DynamicIcon } from "@compose/symbols/dynamic";
import dynamicIconImports from "@compose/symbols/dynamicIconImports";
import { codepoints } from "@compose/symbols/codepoints";
import AirplaneIcon from "@compose/symbols/icons/airplane";
```
