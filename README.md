# @kyomi/glide

Glide is a variable UI sans-serif typeface with continuous weight (100–950) and optical-size axes in roman and italic, plus Glide Mono (400) for code. Distributed here as TTF and WOFF2 with ready-made CSS.

## Install

```sh
bun add @kyomi/glide
```

## Use

```css
@import "@kyomi/glide/css/glide.css";      /* variable roman + italic */
@import "@kyomi/glide/css/glide-mono.css"; /* optional: Glide Mono */

body { font-family: "Glide", system-ui, sans-serif; font-optical-sizing: auto; }
code { font-family: "Glide Mono", ui-monospace, monospace; }
```

In a bundler, `import "@kyomi/glide/css/glide.css"` works the same. Without a package manager, link the CSS through a CDN such as jsDelivr (`https://cdn.jsdelivr.net/npm/@kyomi/glide/css/glide.css`) once published.

If a target can't use variable fonts, use `@kyomi/glide/css/glide-static.css` (ten weights, roman and italic).

## Layout

| Path | Contents |
| --- | --- |
| `fonts/variable/` | `glide-variable.ttf`, `glide-variable-italic.ttf` |
| `fonts/mono/` | `glide-mono.ttf` |
| `fonts/static/` | 20 fixed-weight TTFs (`Glide-<Weight>[Italic].ttf`) |
| `fonts/woff2/` | Generated WOFF2 of all of the above, same subfolders |
| `css/` | `glide.css`, `glide-mono.css`, `glide-static.css` |
| `scripts/build-woff2.py` | Regenerates `fonts/woff2/` (`bun run build`; needs `fonttools` and `brotli`) |

For desktop use (Figma, Font Book, etc.), install the two files in `fonts/variable/`, or the static files if your app lacks variable-font support.

## License

SIL Open Font License 1.1, see [LICENSE](LICENSE). Modified versions can't use the Glide name, and the font files can't be sold on their own.
