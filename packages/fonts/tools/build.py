"""Build every font: run the steps below in order, each one rewriting the files in fonts/ that the one before it left.

    bun run build                    every step (several minutes); commit the result
    bun run build kern               one step on the fonts as they are
    bun run build --from accents     that step and all after it

Most steps read what an earlier one drew, so the order matters. `kern` and `symbols` can be run again on their own.
What a step does, and why, is at the top of its file.
"""
import argparse
import importlib
import sys
import time

STEPS = (
    "base",       # Sans and Mono from sources/base: names, tails on l, points numbered alike in every master
    "figures",    # Mono's figures raised to the height of its capitals
    "serif",      # Serif drawn on top of the base: thinner horizontals, and serifs
    "stress",     # the thin parts of the rounds tilted toward a pen's angle
    "aperture",   # the mouths of c e s a g opened
    "soften",     # corners rounded
    "fair",       # curves evened out where one piece hands over to the next
    "snap",       # align strokes with the baseline and other shared heights
    "accents",    # every accented letter given the body of its finished plain letter
    "harmonize",  # curves kept smooth at the weights between the masters
    "mono",       # balance the flag of 1, the bowls of 8 and the curves of @
    "arrows",     # draw Mono arrows and box characters after smoothing
    "bearings",   # stored side bearings made to match the outlines
    "overlaps",   # glyphs drawn from overlapping pieces marked as such
    "tabular",    # tabular figures limited to the figures
    "layout",     # feature list sorted, and Mono's stylistic sets named
    "display",    # Serif set tighter at large sizes
    "finish",     # repair italic terminals and restore missing base kerning classes
    "kern",       # pairs brought to the spacing of the reference fonts, and none left touching
    "symbols",    # Compose Symbols drawn from the icons of @compose/symbols
)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("steps", nargs="*", metavar="step", help=f"one or more of: {', '.join(STEPS)}")
    ap.add_argument("--from", dest="first", choices=STEPS, metavar="step", help="run this step and all after it")
    args = ap.parse_args()
    unknown = [s for s in args.steps if s not in STEPS]
    if unknown:
        ap.error(f"no step called {', '.join(unknown)}; there are {', '.join(STEPS)}")
    chosen = STEPS[STEPS.index(args.first):] if args.first else [s for s in STEPS if s in args.steps] or STEPS
    for step in chosen:
        print(f"\n{step}")
        started = time.monotonic()
        importlib.import_module(f"tools.steps.{step}").main()
        print(f"  {time.monotonic() - started:.0f}s")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
