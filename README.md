# compose

The Compose design system.

| Path                | Package             | Contents                           |
| ------------------- | ------------------- | ---------------------------------- |
| `packages/ui`       | `@compose/ui`       | Base UI primitives, tokens, motion |
| `packages/symbols`  | `@compose/symbols`  | Icon library                       |
| `packages/fonts`    | `@compose/fonts`    | Compose Sans, Serif and Mono       |
| `packages/tsconfig` | `@compose/tsconfig` | Shared TypeScript settings         |

## Setup

Needs Node 24 and the Bun version in `.bun-version`. Rebuilding fonts also needs [uv](https://docs.astral.sh/uv/).

```bash
bun install
bun run ci
```

## Commands

| Command                         | Does                                                      |
| ------------------------------- | --------------------------------------------------------- |
| `bun run build`                 | Build every package that has a build, in dependency order |
| `bun run check` / `bun run fix` | Format and lint                                           |
| `bun run check:types`           | TypeScript 7 across packages                              |
| `bun run test`                  | UI tests                                                  |
| `bun run stageshow`             | Serve staged scenes of the UI primitives (Agentation)     |
| `bun run validate`              | Icon SVGs and metadata                                    |
| `bun run build:fonts`           | Regenerate the fonts from sources (minutes)               |
| `bun run changeset`             | Record a user-facing change                               |

The toolchain is [Vite+](https://viteplus.dev): `vp run` for tasks, Oxfmt and Oxlint for checks,
tsdown (Rolldown) for the icon build, Vitest for tests. Repo-wide settings are in `vite.config.ts`.
