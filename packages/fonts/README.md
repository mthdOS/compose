# @compose/fonts

The Compose typefaces: Sans and Serif as variable fonts (roman and italic), Mono in one weight, and Symbols, the
[icons](../symbols) as a font.

| Family          | Axes                         | Based on                                                             |
| --------------- | ---------------------------- | -------------------------------------------------------------------- |
| Compose Sans    | `wght` 100–950, `opsz` 14–32 | Compiled base fonts in `sources/base/`                               |
| Compose Serif   | `wght` 100–950, `opsz` 14–32 | Same base, with contrast and serifs added by `scripts/draw-serif.py` |
| Compose Mono    | none, weight 400 only        | Compiled base mono in `sources/base/`                                |
| Compose Symbols | `wght` 100–950               | The SVGs in `../symbols/icons-svg/`, drawn by `scripts/symbols.py`   |

## Use

```css
@import "@compose/fonts"; /* every family */
@import "@compose/fonts/css/sans.css"; /* or one: sans, serif, mono, symbols */

body {
  font-family: "Compose Sans", system-ui, sans-serif;
}
```

`@compose/ui/globals.css` already imports them.

### Icons in text

`css/symbols.css` adds the icons to Compose Sans, Serif and Mono, so their characters work in any Compose text and follow
its size, weight and colour. The browser fetches the file only when a page has one of the characters.
`@compose/symbols/codepoints` has the character of each icon by name.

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
the same base files by `bun run build:serif` (seconds). Right after the import, `scripts/figures.py` lifts Mono's figures to the capitals' height (the base draws them about 9% short), stretching each only along rows that hold nothing but upright strokes so bars and joins keep their thickness. Then `scripts/stress.py` tilts the stress of the rounds (`o b d p q O Q a g e c C` so far) and `scripts/aperture.py` opens the mouths of `c e s a g` in all three families (Mono keeps its `s` as drawn, so it still reads as a small `S`), and `scripts/soften.py` rounds the corners of all three families (except a corner whose edges swing more than 45° between the masters). Last, `scripts/fair.py` evens out the bend where one curve hands over to the next, in every letter and figure, so no curve shows a hitch. `scripts/accents.py` swaps the body of every accented letter for the finished plain letter, serifs included (and rebuilds ł Ł from the finished l and L, and fits each merged ogonek to the foot it hangs from), and `scripts/harmonize.py` keeps smooth points smooth at every weight between the masters, not only at the masters, undoes any contour that crosses itself, and keeps pieces drawn over a stroke (arms, serifs, ogoneks) from poking out of it at any weight. `scripts/bearings.py` then sets every left side bearing to match its outline, `scripts/overlaps.py` flags every glyph drawn from overlapping pieces so renderers that fill each contour on its own still fill the overlaps, `scripts/tabular.py` limits tabular figures (`tnum`) to figures, so `tabular-nums` leaves spaces and punctuation alone, `scripts/layout.py` sorts the GSUB feature list by tag, as the OpenType specification requires, and names Mono's stylistic sets, `scripts/display.py` sets the Serif 0.02em tighter at its display optical size (`opsz` 32), and `scripts/kern.py` kerns the open-sided letters and punctuation toward the reference fonts' pair spacing (`sources/kern-targets.json`, written by `scripts/kern-targets.py`), pushes apart any pair that comes too close at any weight, keeps overhangs from closing up word spaces, corrects every pair in the italics (their bearings come from the slanted base, which sets a stem followed by a round letter too tight), and at the display size gives room back to pairs such as `r y` that the tighter spacing brings too close; it can be rerun on its own. Mono's spacing accents get the cell's width and its vertical metrics are made to agree (`import-base.py`). Before any of that, `scripts/masters.py` (used by the import and the Serif drawing) renumbers glyphs whose heavy master numbers its points differently from Regular, redraws corners the heavy master turns at different points (the small `3`, the cedilla, the ordinals, the ampersands, the italic tabular `3` and `£`) and the numeral `Ⅿ` from its one clean drawing, gives `l`, `fl` and `ffl` their tail (and Mono's `l`, with every letter drawn on it, a tail in place of its symmetric foot), and redraws the merged ţ ț Ţ. `bun run build` runs all these steps in order, and `scripts/symbols.py` after them; commit the result. `bun run verify` (not part of `bun run ci`; it takes over ten minutes) proves every glyph's outline sound at every weight from Thin to Black, not only at the weights a proof shows: no contour crosses itself or turns inside out, no curve hooks back at its end, smooth points stay smooth, and the merged outline does not step where overlapping pieces meet. Between two masters every point moves in a straight line, so each test is a polynomial in the weight, and its roots are the only weights where the answer can change. `bun run proof` serves the proof page at
http://127.0.0.1:4173/proof/.

`scripts/symbols.py` draws Compose Symbols in a few seconds, and runs on its own with `bun run symbols` after an icon
changes. It widens the pen of each line icon to the stem of Compose Sans at the same weight, so run it after the Sans too.
`scripts/check-symbols.mts` compares the icons with the ones the font was built from, and is part of the root
`bun run validate`.

## License

SIL Open Font License 1.1, see [LICENSE](LICENSE). Compose Symbols has the
[MIT license](../symbols/LICENSE.md) of its icons. `sources/*/OFL.txt` carry the
upstream notices.
