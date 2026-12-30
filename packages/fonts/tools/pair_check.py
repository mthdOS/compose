"""Set every pair and every run of three letters in the finished fonts, and list the ones that do not sit together.

mask.py holds each glyph against the lines its family shares; this holds each glyph against its neighbours. Every pair
is set as an app would set it, kerning included, at Thin, Regular and Black:

  touch     Two outlines come closer than TOUCH x-heights, measured on a slant as well as across a row.
  gap       The space between two letters is over GAP wider or tighter than the reference fonts set that pair
            (sources/kern-pairs.json), after the font's own overall looseness is taken out. A pair counts as too wide
            only by as much as it can close before its nearest points meet.
  centre    In a run of three, the middle letter sits over CENTRE units off the place that would make both its gaps
            right, so the run reads as two letters and one. Runs are small letters, a capital before two of them, or capitals.
  merge     r and n set side by side are closer than the counter of m, so the two could read as one m.

Sans and Serif are kerned, so all four apply. Compose Mono keeps every letter in one cell, so it is checked for touching
and merging only. Ligatures are off, to see each letter on its own.

    bun run pairs                         every family
    bun run pairs --only Serif            some families
    bun run pairs --worst 20              also list the widest misses that are within the limits

Exits 1 if anything is reported."""
import argparse
import sys
from collections import defaultdict
from itertools import chain, product
from multiprocessing import Pool

import numpy as np

from tools.steps import kern
from tools.lib.face import Face

from tools.lib.fonts import FILES, weights_of
CLEAR = {100: kern.CLEAR_THIN, 400: kern.CLEAR, 950: kern.CLEAR_HEAVY}  # as near as kern.py sets two outlines
TOUCH = 0.025    # x-heights: kern.py keeps 0.03 to 0.04; rounding and its 5-unit steps take a little of it
GAP = 0.20       # share of the target, either way
CENTRE = 16.0    # units: about a third of a stem at Regular, where the eye starts to see it
LOWER, UPPER = kern.LOWER, kern.UPPER
JOINED = 0.85    # share: r and n stand at least this much of m's own counter apart
SHOWN = 12       # lines per check, font and weight


def counter(face, char, row):
    """The first open space inside a letter at a height, in units."""
    runs = face.runs(face.name(char), row)
    return runs[1][0] - runs[0][1]


def check(job):
    """(faults, misses within the limits) of one font at one weight: [(check, size, text, note)]."""
    family, weight = job
    path = FILES[family]
    if family == "Mono":
        face = Face(f"{family} {weight}", "mono", path)
        face.xh, face.cap = face.ymax("x"), face.ymax("H")
    else:
        face = kern.static_face(path, family, "serif" if "Serif" in family else "sans", weight)
    faults, near = [], []
    chars = [c for c in kern.TOUCHING + kern.EXTRA if face.name(c)]
    adv = kern.shaped_advances(face, chars)
    for (a, b), units in adv.items():
        ga, gb = face.name(a), face.name(b)
        apart = kern.closest(face, ga, gb, units, reach=TOUCH)
        # two letters that sit one above the other (a quote over a comma) are no nearer for being kerned apart
        if apart < TOUCH and (kern.closest(face, ga, gb, units + 20, reach=TOUCH + 0.05) - apart) * face.xh >= 2:
            faults.append(("touch", TOUCH - apart, a + b, f"{apart * face.xh:.0f} units apart"))
    row = face.xh / 2
    (_, r_right), (n_left, _) = (face.profile(face.name(c), np.array([row])) for c in "rn")
    apart, inside = float(n_left[0] + adv[("r", "n")] - r_right[0]), counter(face, "m", row)
    if apart < JOINED * inside:
        faults.append(("merge", inside - apart, "rn", f"{apart:.0f} apart, m's counter is {inside:.0f}"))
    if family == "Mono":
        return faults, near
    italic = family.endswith("Italic")
    targets = kern.spacing_targets(kern.PAIRS, "serif" if "Serif" in family else "sans", italic)
    off = {}  # units each pair is set wider than it should be
    for pair, (units, rows, gap, want) in kern.aims(face, targets, italic).items():
        off[pair], miss = (gap - want) * face.xh, gap / want - 1
        if miss < 0 and not kern.follows(face, *(face.name(c) for c in pair), units, rows, kern.mouths(*pair, italic)):
            off[pair] = 0.0  # as open as this measure can see
        if miss > 0:  # it can be set closer only until its nearest points meet
            spare = kern.closest(face, *(face.name(c) for c in pair), units) - CLEAR[weight]
            off[pair] = min(off[pair], max(0.0, spare * face.xh))
            miss = min(miss, off[pair] / face.xh / want)
        (faults if abs(miss) > GAP else near).append(
            ("gap", abs(miss), pair, f"{off[pair]:+.0f} units, {miss:+.0%} against the reference fonts"))
    for a, b, c in chain(product(LOWER + UPPER, LOWER, LOWER), product(UPPER, UPPER, UPPER)):
        aside = (off[a + b] - off[b + c]) / 2
        (faults if abs(aside) > CENTRE else near).append(
            ("centre", abs(aside), a + b + c, f"{b} sits {abs(aside):.0f} too far {'right' if aside > 0 else 'left'}"))
    return faults, near


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--only", nargs="+", choices=list(FILES), default=list(FILES), help="families to check")
    ap.add_argument("--worst", type=int, default=0, metavar="N", help="also list the N widest misses within the limits")
    args = ap.parse_args()
    jobs = [(family, weight) for family in args.only for weight in weights_of(family)]
    with Pool() as pool:
        results = pool.map(check, jobs, chunksize=1)
    total = 0
    for (family, weight), (faults, near) in zip(jobs, results):
        total += len(faults)
        counts = defaultdict(list)
        for fault in faults:
            counts[fault[0]].append(fault)
        print(f"{family} {weight}: " + (", ".join(f"{len(v)} {k}" for k, v in counts.items()) or "every pair and run sits well"))
        for kind, found in counts.items():
            for _, _, text, note in sorted(found, key=lambda f: -f[1])[:SHOWN]:
                print(f"  {kind:7} {text:4} {note}")
        for kind in ("gap", "centre"):
            for _, _, text, note in sorted((n for n in near if n[0] == kind), key=lambda f: -f[1])[:args.worst]:
                print(f"  ({kind}) {text:4} {note}")
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
