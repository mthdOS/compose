---
title: Record Changes From The Repo Root
impact: HIGH
tags: changesets, monorepo
---

## Record Changes From The Repo Root

```bash
bun run build
bun run check:types
bun run changeset
```

- Run repo commands from the repository root
- Create a changeset for user-facing changes to `packages/symbols`
- The package is private: do not suggest publishing it, or installing it from npm
