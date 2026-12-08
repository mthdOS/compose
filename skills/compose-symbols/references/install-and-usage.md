# Install And Usage

## Canonical Install Commands

Use these commands for package-manager-specific install snippets:

```bash
npm install @compose/symbols
pnpm add @compose/symbols
yarn add @compose/symbols
bun add @compose/symbols
```

Default answer: use the `npm` example unless the user names a different package manager.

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

Use aliases without the `Icon` suffix for Lucide drop-in replacement. The package maps the full Lucide export surface (canonical names and historical aliases such as `AlertCircle`):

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

## Props

The package wrapper explicitly sets the same core props documented today:

- `size`: default `24`
- `color`: default `"currentColor"`
- `strokeWidth`: default `2`
- `absoluteStrokeWidth`: default `false` (scales stroke with `size` when `true`)

Standard SVG props are also passed through. Keep compatibility claims aligned with the actual wrapper implementation when editing docs.
