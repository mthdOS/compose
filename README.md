<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/docs/screenshot-dark.png">
  <img src="apps/docs/screenshot-light.png" width="1600" alt="Compose, the Design System of Method Computer. Beside it, the home page of its documentation site.">
</picture>
<br><br>

| Path                | Package             | Contents                           |
| ------------------- | ------------------- | ---------------------------------- |
| `apps/docs`         | `@compose/docs`     | Documentation site                 |
| `packages/ui`       | `@compose/ui`       | Base UI primitives, tokens, motion |
| `packages/symbols`  | `@compose/symbols`  | 693 icons, 142 of them also filled |
| `packages/fonts`    | `@compose/fonts`    | Compose Sans, Serif, Mono, Symbols |
| `packages/tsconfig` | `@compose/tsconfig` | Shared TypeScript settings         |

`skills/compose` teaches a coding agent to build with Compose, and `skills/compose-symbols` covers the icons. The
documentation is at [compose.method.computer](https://compose.method.computer), with a list for agents at
[/llms.txt](https://compose.method.computer/llms.txt).

Two packages are on npm. [`@mthd/compose`](https://www.npmjs.com/package/@mthd/compose) is the UI and the typefaces, and
[`@mthd/symbols`](https://www.npmjs.com/package/@mthd/symbols) is the icons, as components and as a font. See
[RELEASING.md](RELEASING.md).

## Setup

Needs Node 24 and the Bun version in `.bun-version`. Rebuilding fonts also needs [uv](https://docs.astral.sh/uv/).

```bash
bun install
bun run ci
```

## Commands

| Command                         | Does                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `bun run build`                 | Build every package and app, in dependency order                                                                         |
| `bun run check` / `bun run fix` | Format and lint                                                                                                          |
| `bun run check:types`           | TypeScript 7 across packages and apps                                                                                    |
| `bun run test`                  | UI tests                                                                                                                 |
| `bun run docs`                  | Serve the documentation site                                                                                             |
| `bun run docs:stageshow`        | Serve the documentation site in a staged browser and phone                                                               |
| `bun run stageshow`             | Serve staged scenes of the UI primitives (Agentation), every icon at `/symbols.html`, and the sidebar at `/sidebar.html` |
| `bun run validate`              | Icon SVGs and metadata, and that the icon font matches them                                                              |
| `bun run build:fonts`           | Regenerate the fonts from sources (an hour)                                                                              |
| `bun run build:symbols-font`    | Regenerate only the icon font, after an icon changes (seconds)                                                           |
| `bun run check:fonts`           | List faults in the fonts, and fail on new ones (minutes, or 20 seconds with `--quick`)                                   |
| `bun run changeset`             | Record a user-facing change                                                                                              |
| `bun run pack`                  | Write the npm packages to `dist/`                                                                                        |

The toolchain is [Vite+](https://viteplus.dev): `vp run` for tasks, Oxfmt and Oxlint for checks,
tsdown (Rolldown) for the icon build, Vitest for tests. Repo-wide settings are in `vite.config.ts`.
