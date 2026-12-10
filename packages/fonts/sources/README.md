# Brief

Compose is a general-purpose family for long reading sessions, with a sense of warmth. The base fonts supply the
skeleton: their calm proportions, x-height and weights. Three decisions of our own make it Compose:

1. **Softened corners.** Sharp stroke ends and corners get a small radius, the same in Sans, Serif and Mono.
   This is what ties the three families together.
2. **Open apertures.** The terminals of `c e s a g` are cut more open, so long text stays clear.
3. **Diagonal stress.** The thin parts of the rounds (`o c e b d p q`) tilt toward a pen angle, not sitting
   straight on top. This is the main source of warmth.

The Serif adds thinner horizontals and serifs on top (`scripts/draw-serif.py`).

How to tell if a change works:

- Paragraphs at 14 to 18px set as an even grey, with no word that stands out.
- Warmth comes from stroke variation, open shapes and generous spacing. Check `proof/metrics.html`.
- Sans, Serif and Mono read as one family, so the three details are applied to all of them.
- Judge by words and paragraphs on `proof/spacing.html` and `proof/compare.html`, not single letters.

# Sources

| Folder | Based on | Upstream commit |
| --- | --- | --- |
| `base/` | Compiled variable fonts, the baseline of all three families | see `base/OFL.txt` |
| `sans/` | [Inter](https://github.com/rsms/inter) | `353b61b9f4430d5f420d56605a6e7993e0941470` |
| `mono/` | [Geist Mono](https://github.com/vercel/geist-font) | `ef2597cfc42f4797676df105517ccc0a1cfa6569` |

All are under the SIL Open Font License 1.1. Keep each folder's `OFL.txt`, and ship them with the built fonts.

- Change global settings in `design.toml`.
- Add or tune signature details in `../scripts/quirks.py`.
- Redraw glyphs by opening a `.glyphspackage` in Glyphs 3.
- Run `bun run build:fonts` (needs [uv](https://docs.astral.sh/uv/)) to rewrite `../fonts/`. Commit the result.
- Run `bun run build:ideas` to build each idea in `quirks.py` separately, for comparing on the proof page.
- Run `bun run proof`, then open http://127.0.0.1:4173/proof/.
