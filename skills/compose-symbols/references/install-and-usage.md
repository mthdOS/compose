# Set Up And Use

## Set Up

The package is private, so no package manager can install it from npm. Add it to the `package.json` of a package or app in this repository:

```json
"dependencies": {
  "@compose/symbols": "workspace:*"
}
```

Then run these from the root. The second one generates the icons, which are not committed:

```bash
bun install
bun run build:symbols
```

An app outside this repository can't use the package. Its components come from `@mthd/compose`, which has the icons they draw built in. For the app's own icons, use any React set, such as `lucide-react`.

## Canonical Usage Patterns

### Root imports

Use the root entrypoint for named exports:

```tsx
import { SearchIcon, PlusIcon } from "@compose/symbols";

export function Example() {
  return <SearchIcon size={32} />;
}
```

### Lucide-compatible aliases

Aliases use Lucide names, with or without the `Icon` suffix, and include historical ones such as `AlertCircle`. A Lucide name with no matching icon is not exported, so it fails at build time:

```tsx
import { ChevronDown, Search, Plus, AlertCircle } from "@compose/symbols";
```

### Individual icon import

Use the per-icon path for the best tree-shaking story and import the default export:

```tsx
import AirplaneIcon from "@compose/symbols/icons/airplane";
```

### Dynamic icon loading

`DynamicIcon` loads from the generated import map and expects export keys, not file names:

```tsx
import { DynamicIcon } from "@compose/symbols/dynamic";

<DynamicIcon name="SearchIcon" size={24} />;
```

### In a line of text

Compose Symbols sets an icon as a character, at the size and weight of the words around it. `@compose/fonts/css/compose.css` loads it, and any text in Compose Sans, Serif or Mono can use it:

```tsx
import { codepoints } from "@compose/symbols/codepoints";

<p>
  Press <span aria-hidden="true">{String.fromCodePoint(codepoints["magnifying-glass"])}</span> to
  search
</p>;
```

Hide the character from screen readers, as above, and say in words what it means. Use a component for a button or anything else that is not a sentence.

## Props

The package wrapper explicitly sets the same core props documented today:

- `size`: default `24`
- `color`: default `"currentColor"`
- `strokeWidth`: default `2`
- `absoluteStrokeWidth`: default `false` (scales stroke with `size` when `true`)

Standard SVG props are also passed through. Keep compatibility claims aligned with the actual wrapper implementation when editing docs.
