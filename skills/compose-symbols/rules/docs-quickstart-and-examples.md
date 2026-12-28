---
title: Keep Quick Starts Short and Copyable
impact: HIGH
tags: docs, quickstart, readme
---

## Keep Quick Starts Short and Copyable

The fastest path through the docs should be a valid setup step plus a minimal working import. Readers should not have to infer the correct package, export name, or module shape.

**Incorrect (the package is not on npm, and the per-icon path has a default export):**

```text
npm install @compose/symbols

import { AirplaneIcon } from "@compose/symbols/icons/airplane"
```

**Correct (workspace dependency and a root import):**

```text
"dependencies": { "@compose/symbols": "workspace:*" }

import { SearchIcon } from "@compose/symbols"

export default function App() {
  return <SearchIcon size={20} />
}
```

When editing docs or READMEs:

- Show the workspace dependency, never an install command for this package
- In code for readers outside this repository, import icons from `lucide-react`
- Prefer one short valid component example over a long feature dump
- Render icons as components in examples, never literal unicode/arrow glyphs — show `<ArrowRightIcon />`, not `→` or `↗`
