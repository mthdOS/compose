# Compose Symbols

The icons of [Compose](https://compose.method.computer), the design system of Method Computer: 691 line icons and 138 filled ones, as React components and as a variable font. No dependencies.

See, search and copy them all at [compose.method.computer/symbols](https://compose.method.computer/symbols).

## Install

```bash
npm install @mthd/symbols
```

The components need React 16.8 or later. The font and its codepoints need nothing.

## Use

Each icon comes in two forms with the same name.

As a character of the font, it takes the weight of the text around it. Load the font once, in your stylesheet or your app's entry file:

```css
@import "@mthd/symbols/styles.css";
```

```tsx
import { SearchIcon } from "@mthd/symbols/unicode";

<SearchIcon size={24} weight={400} />;
```

As an SVG, it needs no font:

```tsx
import { SearchIcon } from "@mthd/symbols";

<SearchIcon size={24} strokeWidth={2} />;
```

`magnifying-glass` is `MagnifyingGlassIcon`. 634 [Lucide](https://lucide.dev) names work too, so it is also `SearchIcon` and `Search`.

| Prop          | Form      | Default               | Sets                        |
| ------------- | --------- | --------------------- | --------------------------- |
| `size`        | Both      | `24`                  | Width and height in pixels  |
| `color`       | Both      | `currentColor`        | Colour                      |
| `weight`      | Character | The text's own weight | Lines, from `100` to `950`  |
| `strokeWidth` | SVG       | `2`                   | Lines, in 24ths of the icon |

All other props go to the `<svg>`. An icon as a character is hidden from screen readers until it has an `aria-label`. Give an SVG icon that says something by itself a label too, and hide one that doesn't with `aria-hidden`.

## Without React

Each icon has a fixed Unicode character, in the private range U+F5000 to U+F6FFF:

```css
.saved::before {
  content: "\F5099" / "";
  font-family: "Compose Symbols";
}
```

`ComposeSymbols[wght].ttf` in the `fonts` folder is the same font for design tools.

| Import                             | Contents                                                  |
| ---------------------------------- | --------------------------------------------------------- |
| `@mthd/symbols`                    | Every icon as an SVG component                            |
| `@mthd/symbols/unicode`            | Every icon as a character component. Needs `styles.css`   |
| `@mthd/symbols/styles.css`         | The font                                                  |
| `@mthd/symbols/codepoints`         | The number of each icon's character, by name              |
| `@mthd/symbols/icons/<name>`       | One SVG icon, as the default export                       |
| `@mthd/symbols/dynamic`            | `DynamicIcon`, which loads an SVG icon by name at runtime |
| `@mthd/symbols/dynamicIconImports` | The import function of each SVG icon, by name             |
| `@mthd/symbols/fonts/<file>`       | The font files                                            |

## License

MIT. The icons are based on [Blode Icons](https://github.com/mblode/icons) by Matthew Blode, also MIT.
