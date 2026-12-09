# @compose/fonts

The Compose typefaces: Sans and Serif as variable fonts (roman and italic), Mono in one weight.

| Family        | Axes                         | Based on                                                             |
| ------------- | ---------------------------- | -------------------------------------------------------------------- |
| Compose Sans  | `wght` 100–950, `opsz` 14–32 | Compiled base fonts in `sources/base/`                               |
| Compose Serif | `wght` 100–950, `opsz` 14–32 | Same base, with contrast and serifs added by `scripts/draw-serif.py` |
| Compose Mono  | none, weight 400 only        | Compiled base mono in `sources/base/`                                |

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
sources/base/              Compiled base fonts, the Sans and Mono baseline
sources/sans, mono          Old Inter and Geist Mono Glyphs sources, only used by build:ideas
scripts/                    Build pipeline (Python, run with uv)
fonts/<Family>/variable/    TTF, for desktop apps
fonts/<Family>/webfonts/    WOFF2, for the web
css/                        @font-face declarations
proof/                      Browser pages for checking a build: index.html (specimen),
                            spacing.html (spacing, kerning and texture diagnostics),
                            compare.html (Sans next to Serif), metrics.html (measured
                            against Charter, Georgia and Iowan Old Style; bun run measure)
```

`fonts/` is generated and committed, so consumers need no Python. Sans and Mono
are released from `sources/base/` by `scripts/import-base.py`; Serif is drawn on top of
the same base files by `bun run build:serif` (seconds). Then `scripts/stress.py` tilts the stress of the rounds (`o b d p q O Q a g e c C` so far) and `scripts/aperture.py` opens the mouths of `c e s a g`, and `scripts/soften.py` rounds the corners of all three families. Last, `scripts/fair.py` evens out the bend where one curve hands over to the next, in every letter and figure, so no curve shows a hitch. `scripts/bearings.py` then sets every left side bearing to match its outline, and `scripts/kern.py` matches Serif's pair gaps to Sans's and tightens the pairs both leave open. Before any of that, `scripts/masters.py` (used by the import and the Serif drawing) renumbers glyphs whose heavy master numbers its points differently from Regular, gives `l` its tail, and redraws the merged ţ ț Ţ. `scripts/accents.py` runs just before them and swaps the body of every accented letter for the finished plain letter (and rebuilds ł Ł from the finished l and L). `bun run build` runs all nine steps in order; commit the result. `bun run proof` serves the proof page at
http://127.0.0.1:4173/proof/.

## License

SIL Open Font License 1.1, see [LICENSE](LICENSE). `sources/*/OFL.txt` carry the
upstream notices.
