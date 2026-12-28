---
name: compose
description: Builds interfaces with Compose, the design system in @compose/ui. Covers finding the right primitive, imports, setup, tokens, flavours and checks. Use when adding or changing UI in an app that depends on @compose/ui, picking between primitives such as Dialog and Drawer, or replacing hand-written controls and hard-coded colours.
---

# Compose

`@compose/ui` has React primitives on Base UI and Tailwind 4. For icons, use the `compose-symbols` skill.

## Find a primitive

1. Read <https://compose.method.computer/llms.txt>. It lists every primitive with one line on what it is for.
2. Read the page of each one you might use, at `https://compose.method.computer/<name>.md`. It has working examples.
3. For props and variants, read `packages/ui/src/components/<name>.tsx`. The pages don't list every prop.

Without network access, the same examples are in `apps/docs/src/demos/<name>/`, and the list is
`apps/docs/src/content/primitives/`.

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

The packages are not on npm. The app has to be in the same Bun workspace, with React 19 and Tailwind 4.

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

- Import from the primitive's own path, such as `@compose/ui/components/button`. There is no root import.
- Use tokens for colour, radius, shadow and motion: `bg-card`, `text-muted-foreground`, `rounded-lg`,
  `shadow-popup`, `duration-(--duration-control)`. Don't write a hex value.
- Pick a variant or size before overriding with `className`.
- Put a `Label` or a `Field` with every control, and an `aria-label` on every button that only has an icon.
- To render a primitive as another element, pass `render={<a href="/inbox" />}`. There is no `asChild`.
- A flavour changes the look of a whole app. Set `data-flavour="pages"` or `"studio"` on `<html>`, or leave it
  out for the base. Dark mode is the `dark` class on the same element.
- If a primitive is wrong, fix it in `packages/ui` and not with an override in the app.

## Check the result

- Open it in a browser in light and dark, at 320px wide and on a desktop.
- Reach and use every control with the keyboard alone.
- Try a label long enough to wrap.
- Run `bun run check` and `bun run check:types` from the root.
