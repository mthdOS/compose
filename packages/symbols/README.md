<h3 align="center">@compose/symbols</h3>
<p align="center">694 line icons and 140 filled ones for React, with Lucide-compatible names and props.</p>

## Highlights

- **One drawing for each need:** every icon answers a need that a product has, and no two icons mean the same. [DESIGN.md](DESIGN.md) has the rules
- **One pen:** every line is 2 units wide on a 24 grid and follows `strokeWidth`
- **Also a font:** Compose Symbols has every icon as a character, in weights that match the typefaces
- **Lucide-style aliases:** 623 Lucide names (canonical + historical aliases) import straight from this package
- **Verified, not guessed:** every alias is checked by rendering both icons and comparing them, so a Lucide name never resolves to an unrelated drawing
- **Tree-shakeable:** only ship the icons you use
- **Dynamic imports:** load icons by name at runtime
- **Lucide-compatible props:** `size`, `color`, `strokeWidth`, and `absoluteStrokeWidth`

Compose has its own drawings, so it is not a full replacement for Lucide: Lucide names without a counterpart here are deliberately not exported, and fail at build time instead of silently rendering the wrong icon. Run `bun run verify:lucide-mapping` to see the score behind any pair.

## Install

A private workspace package. Add it to a package in this repo:

```json
{ "dependencies": { "@compose/symbols": "workspace:*" } }
```

## Quick Start

```tsx
import { AirplaneIcon } from "@compose/symbols";

export default function App() {
  return <AirplaneIcon size={32} color="#0066ff" />;
}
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

<span aria-hidden="true">{String.fromCodePoint(codepoints["checkmark-1"])}</span>;
```

A screen reader can't read these characters, so hide them and say the same in words. Use the component when the icon
stands on its own, and the character inside running text, in a `<canvas>`, a terminal or a chart label.

## Find an icon

- By meaning: `icons-data/_concepts.json` gives one icon for each of 1,421 concepts, such as `close` or `settings`.
- By need: `icons-data/_needs.json` groups the icons by what they are for, and says which products need them.
- By eye: run `bun run stageshow` from the root and open `/symbols.html`.
- From a Blode Icons name that isn't here: `icons-data/_successors.json` gives the icon that takes its place.

## Props

All icons accept standard SVG attributes plus:

- `size` — width and height in pixels (default: `24`)
- `color` — stroke/fill color (default: `"currentColor"`)
- `strokeWidth` — stroke width (default: `2`)
- `absoluteStrokeWidth` — scale stroke with size like lucide-react (default: `false`)

## License

The icons are based on [Blode Icons](https://github.com/mblode/icons) by Matthew Blode, [MIT](LICENSE.md).
