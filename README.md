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

## Vulnerable packages

CI runs `bun audit` every day, and whenever `bun.lock` changes. It looks up the packages in that file in npm's list of
known vulnerabilities. Dependabot alerts don't cover `bun.lock`, so they only report the packages named in a
`package.json`. When the audit fails:

1. Run `bun audit fix`. It updates what it can, and lists the rest under `blocked by a dependent's range`, with what
   asks for the vulnerable version.
2. If a `package.json` in this repository asks for it, run `bun audit fix --latest`, which raises the version there.
   Don't use an override: it wouldn't reach people who install the npm packages.
3. If another package asks for it, use `overrides` in `package.json` to pick a fixed version, or a newer version of the
   package that asks for it, and run `bun install`. Remove the override once that package has updated.
4. If `vite-plus` changed, set the `vite` override to what `bun info vite-plus@<version> dependencies.vite` prints, and
   run `bun install`. The icon build needs the two to match.
5. If nothing fixes it yet, add `--ignore=<GHSA ID>` to the command in `.github/workflows/audit.yml` and
   `.tangled/workflows/audit.yml`, with a comment that says why.

Then open a pull request, because a new version can break something. CI runs every check except the font build.

The audit has two gaps:

- It can't see Vite and tsdown, which come bundled inside `vite-plus`. Their fixes come with its releases.
- GitHub stops the daily run after 60 days without activity in the repository. Turn it back on in the Actions tab.
