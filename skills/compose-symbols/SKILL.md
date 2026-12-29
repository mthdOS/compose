---
name: compose-symbols
description: Guides work on the @compose/symbols package in this monorepo. Covers setup and import paths, Lucide-compatible aliases, DynamicIcon naming, repo conventions, and release workflow. Use when working with @compose/symbols, blode-icons, icon quick starts, docs examples, export changes, or maintaining the React icon package in this repo.
---

# Blode Icons React

`@compose/symbols` is the React icon package in this monorepo. Treat it as the default context when the request mentions `@compose/symbols`, `blode-icons`, icon imports from this repo, package quick starts, or docs examples built from this library.

It has two names. Inside this repository it is `@compose/symbols`, a workspace dependency. On npm it is `@mthd/symbols`, the same code with a stylesheet that loads the font. Use that name in every app outside the repository.

Every icon comes in two forms with the same name: a character of the font from `/unicode`, and an SVG from the root. Use `/unicode` in Compose, its sites and any app that loads the font. Use the SVG where the font can't load, such as an email or an image.

The set has 691 icons, and 138 of them also have a filled form, such as `BookmarkIcon` and `BookmarkFilledIcon`. Each one answers a need that a product has. To find the icon for an idea, look the idea up in `packages/symbols/icons-data/_concepts.json`: each concept has one icon. The same icons are a variable font, Compose Symbols, for use in a line of text.

Before adding, drawing or replacing an icon, read `packages/symbols/DESIGN.md`.

Use generic icon-library or Lucide knowledge only for concepts this skill does not override.

## Reference Files

Load only what the task needs.

| File                              | Read when                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `references/install-and-usage.md` | Explaining setup, quick starts, import styles, props, or `DynamicIcon` usage                           |
| `references/api-surface.md`       | Changing exports, validating import paths, or writing examples that rely on the public package surface |
| `references/repo-conventions.md`  | Editing the package, running builds, or recording a change                                             |
| `references/source-of-truth.md`   | Existing docs or examples disagree and you need to resolve the conflict                                |

## Rules

Load the relevant rule files before writing code snippets, docs copy, or package-surface changes.

| Priority | Category                   | Impact   | Prefix  | Rules |
| -------- | -------------------------- | -------- | ------- | ----- |
| 1        | Public API and naming      | CRITICAL | `api-`  | 2     |
| 2        | Docs and quick starts      | HIGH     | `docs-` | 1     |
| 3        | Repo workflow and releases | HIGH     | `repo-` | 1     |

See `rules/_sections.md` for category definitions before loading an individual rule file.

## Source Of Truth

Use `references/source-of-truth.md` when READMEs, docs examples, and generated package output disagree.

## Workflow

Copy this checklist when the task is substantial:

```text
Blode Icons React workflow:
- [ ] Step 1: Identify the task mode
- [ ] Step 2: Load the matching reference files
- [ ] Step 3: Inspect the local package source
- [ ] Step 4: Apply Blode Icons defaults and relevant rule files
- [ ] Step 5: Validate commands, imports, and release implications
```

### Step 1: Identify the task mode

Sort the task into one of these modes:

- Package usage or onboarding help
- Docs examples or README copy
- Package implementation or export changes
- Release or versioning work

### Step 2: Load the matching references

- Setup or usage help: read `references/install-and-usage.md`
- Export paths or API questions: read `references/api-surface.md`
- In-repo changes or release workflow: read `references/repo-conventions.md`
- Conflicting examples or docs drift: read `references/source-of-truth.md`

### Step 3: Apply Blode Icons defaults

Unless the user explicitly asks for something else:

- In this repo, set it up with `"@compose/symbols": "workspace:*"` in the `dependencies` of a package, then `bun install`. Everywhere else, run `npm install @mthd/symbols`. Never write `npm install @compose/symbols`: that scope belongs to someone else
- Import named icons from `/unicode`, and from the root entrypoint only when they have to be SVGs
- Set the lines of a `/unicode` icon with `weight` or the text's own font weight, and those of an SVG with `strokeWidth`
- Use `@compose/symbols/icons/<kebab-name>` only for per-icon default imports
- Use `@compose/symbols/dynamic` for `DynamicIcon` and `@compose/symbols/dynamicIconImports` only when the raw import map is required
- Treat `DynamicIcon` names as exported component keys such as `SearchIcon`, `Search`, or `ChevronDownIcon`, not kebab-case filenames
- Treat Lucide-style aliases as a mapped compatibility layer, not the only naming scheme; the full library uses `Icon` suffix exports
- Run repo commands from the monorepo root

### Step 4: Load rule files before writing

- Import paths or naming questions: `rules/api-import-paths.md`
- Lucide-compatibility claims or `DynamicIcon` examples: `rules/api-lucide-compatibility.md`
- Quick starts, setup docs, or README snippets: `rules/docs-quickstart-and-examples.md`
- Release, changesets, or monorepo workflow: `rules/repo-release-and-changesets.md`

### Step 5: Validate before finishing

- Commands match the package or monorepo root workflow
- Public import paths exist in `packages/symbols/package.json`
- Examples use valid module shapes: named exports from the root, default exports from `./icons/*`
- `DynamicIcon` examples use real export keys from `dynamicIconImports`
- User-facing package changes include a changeset before merge

## Guardrails

- Do not answer package-specific requests with `lucide-react` imports, unless the task compares the two for a migration.
- Do not recommend internal `src/*` or `dist/*` imports as public API.
- Do not assume every icon has a Lucide alias, or that every Lucide icon has one here: 634 Lucide names are mapped.
- Do not assume an icon has a filled form. Filled is for a lasting state, severity, playback and the current place.
- Do not draw a second icon for a concept that has one.
- Do not rename or remove a published icon without a breaking version (minor below 1.0, major after), and never give its character to another one.
