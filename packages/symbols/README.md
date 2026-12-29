<h3 align="center">@compose/symbols</h3>
<p align="center">693 line icons and 142 filled ones for React and as a font, with Lucide-compatible names and props.</p>

## Highlights

- **One drawing for each need:** every icon answers a need that a product has, and no two icons mean the same. [DESIGN.md](DESIGN.md) has the rules
- **One pen:** lines are 2 units wide on a 24 grid and follow `strokeWidth`. Bare waves, such as `wifi`, are heavier, so they look the same weight
- **Also a font:** Compose Symbols has every icon as a character, in weights that match the typefaces
- **No dependencies:** only React, as a peer
- **Lucide-style aliases:** 634 Lucide names (canonical + historical aliases) import straight from this package
- **Verified, not guessed:** every alias is checked by rendering both icons and comparing them, so a Lucide name never resolves to an unrelated drawing
- **Tree-shakeable:** only ship the icons you use
- **Dynamic imports:** load icons by name at runtime
- **Lucide-compatible props:** `size`, `color`, `strokeWidth`, and `absoluteStrokeWidth`

Compose has its own drawings, so it is not a full replacement for Lucide: Lucide names without a counterpart here are deliberately not exported, and fail at build time instead of silently rendering the wrong icon. Run `bun run verify:lucide-mapping` to see the score behind any pair.

## Install

In this repository, add it to the `package.json` of a package or app:

```json
{ "dependencies": { "@compose/symbols": "workspace:*" } }
```

On npm it is `@mthd/symbols`, with the same entry points and a stylesheet that loads the font. `scripts/pack/symbols.ts`
makes that package, and [its README](../../scripts/pack/symbols.md) is what npm shows.

## Quick Start

```tsx
import { AirplaneIcon } from "@compose/symbols/unicode";

export default function App() {
  return <AirplaneIcon size={32} weight={400} />;
}
```

This is the form that Compose and its sites use. It draws a character of the font, which `@compose/ui/globals.css` loads,
at the weight of the text around it. For a page without the font, or for a line that follows `strokeWidth`, import the
same name as an SVG:

```tsx
import { AirplaneIcon } from "@compose/symbols";

<AirplaneIcon size={32} strokeWidth={1.5} />;
```

### Tree-shaking import

```tsx
import AirplaneIcon from "@compose/symbols/icons/airplane";
```

### Faster builds in Next.js

Add the package to `optimizePackageImports` so barrel imports are rewritten to per-icon deep imports automatically — no need to change your import style:

```ts
// next.config.ts
export default {
  experimental: { optimizePackageImports: ["@compose/symbols"] },
};
```

### Dynamic icon

```tsx
import { DynamicIcon } from "@compose/symbols/dynamic";

<DynamicIcon name="AirplaneIcon" size={24} />;
```

### In text

The font Compose Symbols has every icon as a character. `@compose/fonts` adds it to Compose Sans, Serif and Mono, so an
icon takes the size, weight and colour of the text around it:

```tsx
import { codepoints } from "@compose/symbols/codepoints";

<span aria-hidden="true">{String.fromCodePoint(codepoints["checkmark"])}</span>;
```

A screen reader can't read these characters, so hide them and say the same in words. Use a component when the icon
stands on its own, and the character inside running text, in a `<canvas>`, a terminal or a chart label.

## Find an icon

- By meaning: `icons-data/_concepts.json` gives one icon for each of 1,437 concepts, such as `close` or `settings`.
- By need: `icons-data/_needs.json` groups the icons by what they are for, and says which products need them.
- By eye: run `bun run stageshow` from the root and open `/symbols.html`.
- From a Blode Icons name that isn't here: `icons-data/_successors.json` gives the icon that takes its place.

## Props

All icons accept standard SVG attributes plus:

- `size` — width and height in pixels (default: `24`)
- `color` — stroke/fill color (default: `"currentColor"`)
- `weight` — in `/unicode` only: the weight of the lines, from `100` to `950` (default: the weight of the text)
- `strokeWidth` — SVG only: stroke width (default: `2`)
- `absoluteStrokeWidth` — SVG only: scale stroke with size like lucide-react (default: `false`)

An icon from `/unicode` is hidden from screen readers until it has an `aria-label`.

## License

The icons are based on [Blode Icons](https://github.com/mblode/icons) by Matthew Blode, [MIT](LICENSE.md).
