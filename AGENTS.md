# compose

Design system monorepo on Bun workspaces. See `README.md` for packages and commands.

- Verify changes with `bun run ci`. CI runs the same checks side by side, only those a pull request affects, plus the browser tests and the font tools' tests: see `.avrea/workflows/ci.yml` (Avrea CI).
- Run commands from the root. Format and lint settings live only in the root `vite.config.ts`.
- `packages/symbols/src` and `dist` are generated; `packages/fonts/fonts` is generated and committed.
- Read a package's own `AGENTS.md` or `README.md` before editing inside it.
