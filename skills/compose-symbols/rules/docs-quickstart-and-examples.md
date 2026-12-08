---
title: Keep Quick Starts Short and Copyable
impact: HIGH
tags: docs, quickstart, readme
---

## Keep Quick Starts Short and Copyable

The fastest path through the docs should be a valid install command plus a minimal working import. Readers should not have to infer the correct package, export name, or module shape.

**Incorrect (generic or stale onboarding examples):**

```text
npm install lucide-react

import { AirplaneIcon } from "@compose/symbols/icons/airplane"
```

**Correct (package-first quick start):**

```text
npm install @compose/symbols

import { SearchIcon } from "@compose/symbols"

export default function App() {
  return <SearchIcon size={20} />
}
```

When editing docs or READMEs:

- Default to the `npm install @compose/symbols` quick start
- Add `pnpm`, `yarn`, or `bun` variants only when the UI or context calls for them
- Prefer one short valid component example over a long feature dump
- Render icons as components in examples, never literal unicode/arrow glyphs — show `<ArrowRightIcon />`, not `→` or `↗`
