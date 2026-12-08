# compose

Design system monorepo on Bun workspaces. See `README.md` for packages and commands.

- Verify changes with `bun run ci`, the same sequence CI runs.
- Run commands from the root. Format and lint settings live only in the root `vite.config.ts`.
- `packages/symbols/src` and `dist` are generated; `packages/fonts/fonts` is generated and committed.
- Read a package's own `AGENTS.md` or `README.md` before editing inside it.
