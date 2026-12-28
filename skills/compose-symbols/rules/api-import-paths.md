---
title: Use Only Public Import Paths
impact: CRITICAL
tags: imports, exports, package-surface
---

## Use Only Public Import Paths

`@compose/symbols` exposes a small public surface. Docs, examples, and consuming code should stay on that surface instead of reaching into generated files.

**Incorrect (private paths and wrong module shapes):**

```tsx
import { SearchIcon } from "@compose/symbols/dist/all-icons";
import { AirplaneIcon } from "@compose/symbols/icons/airplane";
import { DynamicIcon } from "@compose/symbols/src/dynamic";
```

**Correct (use exported entrypoints and module shapes):**

```tsx
import { SearchIcon, type LucideProps } from "@compose/symbols";
import { DynamicIcon } from "@compose/symbols/dynamic";
import dynamicIconImports from "@compose/symbols/dynamicIconImports";
import AirplaneIcon from "@compose/symbols/icons/airplane";
```

Use these import rules:

- Root entrypoint for named icon exports and type exports
- `@compose/symbols/unicode` for named icons, and the root for the same names as SVGs
- `@compose/symbols/icons/<kebab-name>` for per-icon default imports only
- `@compose/symbols/dynamic` for `DynamicIcon`
- `@compose/symbols/dynamicIconImports` only when the raw generated map is required
- Never document `src/*` or `dist/*` imports as public API
