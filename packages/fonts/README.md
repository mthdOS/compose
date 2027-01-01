# @compose/fonts

The Compose typefaces: Sans and Serif as variable fonts (roman and italic), Mono in one weight, and Symbols, the
[icons](../symbols) as a font.

| Family          | Axes                         | Based on                                                               |
| --------------- | ---------------------------- | ---------------------------------------------------------------------- |
| Compose Sans    | `wght` 100–950, `opsz` 14–32 | Compiled base fonts in `sources/base/`                                 |
| Compose Serif   | `wght` 100–950, `opsz` 14–32 | Same base, with contrast and serifs added by `tools/steps/serif.py`    |
| Compose Mono    | none, weight 400 only        | Compiled base mono in `sources/base/`                                  |
| Compose Symbols | `wght` 100–950               | The SVGs in `../symbols/icons-svg/`, drawn by `tools/steps/symbols.py` |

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
fonts/<Family>/variable/   TTF, for desktop apps
fonts/<Family>/webfonts/   WOFF2, for the web
css/                       @font-face declarations
sources/                   what the build starts from: base fonts, and the spacing to kern toward
tools/                     builds, checks and scores the fonts (Python, run with uv)
proof/                     pages for judging a build by eye
```

`fonts/` is generated and committed, so using the fonts needs no Python.

## Tools

Every command runs from the repo root as `bun run --cwd packages/fonts <command>`. They need
[uv](https://docs.astral.sh/uv/) and `hb-shape` (`brew install harfbuzz`).

| Command       | Does                                                                                                            | Takes       |
| ------------- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| `build`       | Builds every font. `build kern` runs one step, `build --from accents` that step and the ones after it           | up to 1 h   |
| `symbols`     | Builds only Compose Symbols, after an icon changes                                                              | seconds     |
| `check:fonts` | Lists what is wrong with the fonts, and fails on anything new. `--quick` leaves out outlines, the slow one      | 5 min, 20 s |
| `mask`        | Checks stroke widths, alignments and curves at each master. Use `--only Serif --glyphs xk1` to narrow the check |             |
| `pairs`       | Checks pair spacing and the position of the middle letter in three-letter runs at each master                   |             |
| `score`       | Scores Sans, Serif and Mono against fonts of the same type, for `proof/score.html`                              | 1 min       |
| `diff`        | Lists the characters that differ from the last commit, or from the branch you name. `--svg` draws them          | 30 s        |
| `targets`     | Measures how the reference fonts space each pair, for the build to kern toward                                  | 20 s        |
| `test:fonts`  | Tests the checks on letters drawn wrong on purpose                                                              | 10 s        |
| `proof`       | Serves the proof pages at http://127.0.0.1:4173/proof/                                                          |             |

```
tools/
  build.py  check.py  score.py  diff.py  targets.py  tests.py    the commands above
  known-faults.txt                                               faults the fonts still have, one per line
  steps/                                                         one file per build step
  checks/                                                        one file per check
  lib/                                                           what steps and checks share
```

`score` and `targets` measure fonts that come with macOS, so they only run on a Mac. `check:fonts` and `score` are not
part of `bun run ci`. CI runs `test:fonts` on pull requests that change the fonts or their tools, and `build` once the
change is on `main`.

### Build

`tools/build.py` lists the steps in order, each with what it does. A step is a file in `tools/steps` with a `main()`,
and rewrites the fonts the step before it left. Commit the fonts together with the change that made them.

### Checks

| Check         | Looks for                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------ |
| `kerning`     | Letters that touch, pairs wider or tighter than in fonts of the same type, uneven accented pairs |
| `spacing`     | Letters with the same side but another amount of room beside it                                  |
| `mask`        | Shapes that should match but do not, laid over each other as dots                                |
| `curvature`   | Kinks, sudden changes of bend and waves in a curve                                               |
| `consistency` | Strokes, heights and overshoots that differ from letter to letter                                |
| `legibility`  | Characters that are easy to take for each other, such as `I` and `l`                             |
| `figures`     | Figures that do not line up in a table or match the text                                         |
| `features`    | Missing characters and features, and an `f` that runs into the next letter                       |
| `files`       | TTF and WOFF2 that differ, and line heights, names or licences that do not agree                 |
| `outlines`    | Outlines that cross, fold or step at any weight from Thin to Black                               |

`proportions` has nothing to find wrong, so only `score` uses it. `symbols.mts` compares the icons with those Compose
Symbols was built from, and is part of `bun run validate`.

To look closer at what `mask` finds, run `check:fonts --svg` and open `reports/mask`: grey dots are in both shapes, red
and blue in only one.

When a fault is fixed, or a new one is accepted, run `check:fonts --update` and commit `tools/known-faults.txt`.

To add a check, add a file to `tools/checks` and its name to `CHECKS` in `tools/check.py`. `tools/lib/checks.py` says what
the file has to contain. Give it a weight in `tools/score.py` if it measures something other fonts can be compared on.

### Score

Each type is scored only against its own: 8 sans, 8 serif and 6 mono fonts, listed in `tools/lib/references.py`. The
number is the share of those fonts that do no better, or how close Compose is to them where there is no better, such as
x-height. It compares what can be measured, at Regular. It does not say which font is nicer to read.

## License

SIL Open Font License 1.1, see [LICENSE](LICENSE). Compose Symbols has the
[MIT license](../symbols/LICENSE.md) of its icons. `sources/base/OFL.txt` has
the notice of the base fonts.
