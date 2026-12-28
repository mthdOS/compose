# Set Up And Use

## Set Up

### In this repository

Add it to the `package.json` of a package or app:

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

`@compose/ui/globals.css` loads the font.

### In any other app

```bash
npm install @mthd/symbols
```

```css
@import "@mthd/symbols/styles.css";
```

The stylesheet loads the font. Leave it out if the app has `@mthd/compose/styles.css`, which loads the same one. In the examples below, write `@mthd/symbols` for `@compose/symbols`.

## Canonical Usage Patterns

### Characters

Use `/unicode` for named icons. Each one takes the weight of the text around it, or its own `weight`:

```tsx
import { SearchIcon, PlusIcon } from "@compose/symbols/unicode";

export function Example() {
  return <SearchIcon size={32} weight={400} />;
}
```

### SVGs

Use the root entrypoint where the font can't load:

```tsx
import { SearchIcon } from "@compose/symbols";

<SearchIcon size={32} strokeWidth={1.5} />;
```

### Lucide-compatible aliases

Aliases use Lucide names, with or without the `Icon` suffix, and include historical ones such as `AlertCircle`. A Lucide name with no matching icon is not exported, so it fails at build time:

```tsx
import { ChevronDown, Search, Plus, AlertCircle } from "@compose/symbols/unicode";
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

Both forms take:

- `size`: default `24`
- `color`: default `"currentColor"`

A character also takes `weight`, from `100` to `950`, which defaults to the weight of the text. It is hidden from screen readers until it has an `aria-label`.

An SVG also takes:

- `strokeWidth`: default `2`
- `absoluteStrokeWidth`: default `false` (scales stroke with `size` when `true`)

Standard SVG props are also passed through. Keep compatibility claims aligned with the actual wrapper implementation when editing docs.
