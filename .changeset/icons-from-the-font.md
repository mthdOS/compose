---
"@compose/ui": minor
---

Components draw their icons as characters of the Compose Symbols font, so an icon's lines are as heavy as the text beside it.

- `styles.css` and `globals.css` load the font: 169 KB, only on a page that shows an icon. If you load the typefaces yourself, add `fonts/css/symbols.css`.
- `--icon-weight` sets the weight of the icons that don't follow the text, such as the checkmark in a Checkbox.
- A Toast with the type `warning` shows a triangle, so it no longer looks like an error in another colour. A loading Toast spins the same ring as Spinner.
