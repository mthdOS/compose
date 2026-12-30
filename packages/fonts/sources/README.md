# Brief

Compose is a general-purpose family for long reading sessions, with a sense of warmth. The base fonts supply the
skeleton: their calm proportions, x-height and weights. Three decisions of our own make it Compose:

1. **Softened corners.** Sharp stroke ends and corners get a small radius, the same in Sans, Serif and Mono.
   This is what ties the three families together.
2. **Open apertures.** The terminals of `c e s a g` are cut more open, so long text stays clear.
3. **Diagonal stress.** The thin parts of the rounds (`o c e b d p q`) tilt toward a pen angle, not sitting
   straight on top. This is the main source of warmth.

The Serif adds thinner horizontals and serifs on top (`tools/steps/serif.py`).

How to tell if a change works:

- Paragraphs at 14 to 18px set as an even grey, with no word that stands out.
- Warmth comes from stroke variation, open shapes and generous spacing. Check contrast, x-height and width in `proof/score.html`.
- Sans, Serif and Mono read as one family, so the three details are applied to all of them.
- Judge by words and paragraphs on `proof/spacing.html` and `proof/compare.html`, not single letters.

# Sources

| File | What it is |
| --- | --- |
| `base/` | Compiled variable fonts, the start of all three families. `base/OFL.txt` is their licence: keep it, and ship it with the built fonts. |
| `kern-targets.json` | The gap that well-spaced fonts of the same type give each pair, as a share of the font's own usual gap. `bun run targets` measures it. |
| `kern-closest.json` | How near the two letters of each pair come in those fonts, from the same command. |

`packages/fonts/README.md` says how to build and check the fonts.
