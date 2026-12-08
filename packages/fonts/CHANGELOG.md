# Changelog

## Unreleased
- Compose Sans and Mono are now released from the compiled base fonts (`sources/base/`). Sans weight range is 100–950; Mono is a single weight with no italic. Compose Serif is redrawn on the base proportions: thinner horizontals plus serifs, added by `scripts/draw-serif.py`. Its optical-size axis no longer changes advances. All three families get softened corners from `scripts/soften.py`. Sans and Serif get open apertures on `c e s a g` from `scripts/aperture.py`, which cuts each terminal back along its curve. Sans and Serif get diagonal stress on `o b d p q O Q a g e c C` from `scripts/stress.py`. Serif feet and flags now join the stem along its real edge, with no step. `scripts/fair.py` evens out the bend between consecutive curves in every letter and figure of all three families.

## 0.1.0
- Compose Sans, Serif and Mono variable fonts with CSS entry points.
