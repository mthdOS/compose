<h3 align="center">@compose/symbols</h3>
<p align="center">4,193 icons for React, with Lucide-compatible names and props.</p>

## Highlights

- **Lucide-style aliases:** 579 Lucide names (canonical + historical aliases) import straight from this package
- **Verified, not guessed:** every alias is checked by rendering both icons and comparing them, so a Lucide name never resolves to an unrelated drawing
- **Tree-shakeable:** only ship the icons you use
- **Dynamic imports:** load icons by name at runtime
- **Lucide-compatible props:** `size`, `color`, `strokeWidth`, and `absoluteStrokeWidth`

Blode is its own icon set rather than a Lucide clone, so it is not a full drop-in replacement: Lucide names without a genuine Blode counterpart are deliberately not exported, and fail at build time instead of silently rendering the wrong icon. Run `bun run verify:lucide-mapping` to see the score behind any pair.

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

## Props

All icons accept standard SVG attributes plus:

- `size` — width and height in pixels (default: `24`)
- `color` — stroke/fill color (default: `"currentColor"`)
- `strokeWidth` — stroke width (default: `2`)
- `absoluteStrokeWidth` — scale stroke with size like lucide-react (default: `false`)

## License

The icons are [Blode Icons](https://github.com/mblode/icons) by Matthew Blode, [MIT](LICENSE.md).
