---
name: compose
description: Builds interfaces with Compose, the design system in @mthd/compose on npm and @compose/ui in its own repository. Covers finding the right primitive, imports, setup, tokens, flavours and checks. Use when adding or changing UI in an app that depends on either, picking between primitives such as Dialog and Drawer, or replacing hand-written controls and hard-coded colours.
---

# Compose

Compose has React primitives on Base UI and Tailwind 4. The package has two names:

- `@mthd/compose` is the one on npm. Use it in every app outside the Compose repository.
- `@compose/ui` is the same code inside that repository. The `@compose` scope on npm belongs to someone else.

## Find a primitive

1. Read <https://compose.method.computer/llms.txt>. It lists every primitive with one line on what it is for.
2. Open the link of each one you might use. It has working examples. Some primitives share a page, and the end of the
   link, such as `#combobox`, names the heading to read there.
3. For props and variants, read `node_modules/@mthd/compose/dist/components/<name>.d.ts`, or
   `packages/ui/src/components/<name>.tsx` in the repository. The pages don't list every prop.

In the repository, the same examples are in `apps/docs/src/demos/<name>/`, and the pages
are in `apps/docs/src/content/primitives/`.

Check the list before writing a control by hand. These are easy to mix up:

| Need                              | Use                                                       |
| --------------------------------- | --------------------------------------------------------- |
| One short task over the page      | `dialog`, or `alert-dialog` before something irreversible |
| A panel from the edge of a screen | `drawer`                                                  |
| One value from a short list       | `select`, or `radio-group` when every option should show  |
| One value from a long list        | `combobox`, or `autocomplete` when any text is allowed    |
| A setting that applies at once    | `switch`. Use `checkbox` when a form submits it           |
| An amount of a fixed total        | `meter`. Use `progress` for a task that finishes          |
| A row with media, text, actions   | `item`                                                    |

## Set up an app

The app needs React 19.2 and Tailwind 4.

```bash
npm install @mthd/compose
```

```css
@import "tailwindcss";
@import "@mthd/compose/styles.css";
```

```tsx
import { Button } from "@mthd/compose";
```

For icons, use the set the app has. If it has none, run `npm install @mthd/symbols` and import from
`@mthd/symbols/unicode`. The styles above load their font. Find one at <https://compose.method.computer/symbols.md>.

### Inside the Compose repository

Depend on the workspace packages, and point Tailwind at the source:

```json
"dependencies": {
  "@compose/fonts": "workspace:*",
  "@compose/symbols": "workspace:*",
  "@compose/ui": "workspace:*"
}
```

```css
@import "tailwindcss";
@import "@compose/ui/globals.css";
@source "../../../packages/ui/src";
```

The `@source` path is relative to the stylesheet. If components render with no styles, that path is wrong.

## Rules

- From npm, import from `@mthd/compose` or a primitive's own path, such as `@mthd/compose/button`. In the repository,
  the path is `@compose/ui/components/button`, and there is no root import. Icons come from `@compose/symbols/unicode`, which
  has its own skill, `compose-symbols`.
- Use tokens for colour, radius, shadow and motion: `bg-card`, `text-muted-foreground`, `rounded-lg`,
  `shadow-popup`, `duration-(--duration-control)`. Don't write a hex value.
- Pick a variant or size before overriding with `className`.
- Put a `Label` or a `Field` with every control, and an `aria-label` on every button that only has an icon.
- To render a primitive as another element, pass `render={<a href="/inbox" />}`. There is no `asChild`.
- A flavour changes the look of a whole app. Set `data-flavour="pages"` or `"studio"` on `<html>`, or leave it
  out for the base. Dark mode is the `dark` class on the same element.
- In the repository, fix a primitive that is wrong in `packages/ui`, not with an override in the app.

## Check the result

- Open it in a browser in light and dark, at 320px wide and on a desktop.
- Reach and use every control with the keyboard alone.
- Try a label long enough to wrap.
- Run the app's own lint and type checks. In the repository, those are `bun run check` and `bun run check:types`.
