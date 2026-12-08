# @compose/fonts

The Compose typefaces as variable fonts, weight 100–900, roman and italic.

| Family        | Axes                 | Based on                                                     |
| ------------- | -------------------- | ------------------------------------------------------------ |
| Compose Sans  | `wght`, `opsz` 14–32 | Inter                                                        |
| Compose Serif | `wght`, `opsz` 14–32 | Inter, with contrast and serifs added by `scripts/serifs.py` |
| Compose Mono  | `wght`               | Geist Mono                                                   |

## Use

```css
@import "@compose/fonts"; /* all three families */
@import "@compose/fonts/css/sans.css"; /* or one: sans, serif, mono */

body {
  font-family: "Compose Sans", system-ui, sans-serif;
}
```

`@compose/ui/globals.css` already imports them.

## Layout

```
sources/                    Glyphs sources and design.toml
scripts/                    Build pipeline (Python, run with uv)
fonts/<Family>/variable/    TTF, for desktop apps
fonts/<Family>/webfonts/    WOFF2, for the web
css/                        @font-face declarations
proof/                      Browser page for checking a build
```

`fonts/` is generated and committed, so consumers need no Python. After editing
`sources/` or `scripts/`, run `bun run build:fonts` (a few minutes) and commit
the result. `bun run proof` serves the proof page at
http://127.0.0.1:4173/proof/.

## License

SIL Open Font License 1.1, see [LICENSE](LICENSE). `sources/*/OFL.txt` carry the
upstream notices.
