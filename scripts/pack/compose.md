# Compose

The design system of Method Computer: 60 React components on [Base UI](https://base-ui.com) and Tailwind CSS 4, with its own typefaces, light and dark themes, and motion.

Documentation: [compose.method.computer](https://compose.method.computer)

## Install

Needs React 19.2 and Tailwind CSS 4.

```bash
npm install @mthd/compose
```

Import the styles in your app's stylesheet, after Tailwind:

```css
@import "tailwindcss";
@import "@mthd/compose/styles.css";
```

## Use

```tsx
import { Button } from "@mthd/compose";

export function Save() {
  return <Button variant="secondary">Save</Button>;
}
```

Each component also has its own path, such as `@mthd/compose/button`. It loads faster in development, because the bundler reads one file instead of all of them.

| Import                           | Contents                                                       |
| -------------------------------- | -------------------------------------------------------------- |
| `@mthd/compose`                  | Every component                                                |
| `@mthd/compose/<component>`      | One component: `button`, `dialog`, `alert-dialog`              |
| `@mthd/compose/hooks/<hook>`     | Hooks, such as `use-media`                                     |
| `@mthd/compose/lib/<name>`       | Utilities, such as `motion`, `focus` and `utils`               |
| `@mthd/compose/styles.css`       | Theme, tokens and typefaces for Tailwind                       |
| `@mthd/compose/styles/<file>`    | Parts of it, such as `tokens.css` for plain custom properties  |
| `@mthd/compose/fonts/css/<file>` | The typefaces alone: `compose.css`, or `sans`, `serif`, `mono` |
| `@mthd/compose/effect/<name>`    | Custom elements for pages without React, built on Effect       |

## Icons

The components include the icons they draw. For your own, use any set of React icons, such as [Lucide](https://lucide.dev).

## License

MIT. The typefaces are under the [SIL Open Font License 1.1](https://openfontlicense.org), and the icons are [Blode Icons](https://github.com/mblode/icons) by Matthew Blode, also MIT. Each license is in the package.
