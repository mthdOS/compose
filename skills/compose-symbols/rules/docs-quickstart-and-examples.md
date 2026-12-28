---
title: Keep Quick Starts Short and Copyable
impact: HIGH
tags: docs, quickstart, readme
---

## Keep Quick Starts Short and Copyable

The fastest path through the docs should be a valid setup step plus a minimal working import. Readers should not have to infer the correct package, export name, or module shape.

**Incorrect (that name on npm is someone else’s, and the per-icon path has a default export):**

```text
npm install @compose/symbols

import { AirplaneIcon } from "@compose/symbols/icons/airplane"
```

**Correct for a reader outside this repository:**

```text
npm install @mthd/symbols

@import "@mthd/symbols/styles.css";

import { SearchIcon } from "@mthd/symbols/unicode"

export default function App() {
  return <SearchIcon size={20} />
}
```

When editing docs or READMEs:

- In docs for people who work in this repository, show the workspace dependency and `@compose/symbols`
- In code for everyone else, show `@mthd/symbols` and its stylesheet
- Prefer one short valid component example over a long feature dump
- Render icons as components in examples, never literal unicode/arrow glyphs — show `<ArrowRightIcon />`, not `→` or `↗`
