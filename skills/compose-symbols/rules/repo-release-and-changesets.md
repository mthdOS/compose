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
- Follow `RELEASING.md` to publish it as `@mthd/symbols`. Renaming or removing an icon is a breaking change: `minor` while the version is below 1.0, `major` after that
