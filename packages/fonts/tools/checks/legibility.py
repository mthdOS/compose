"""Legibility: can a reader tell each character from the ones it resembles?

  lookalike   Two characters that carry different meanings are drawn almost alike. How far apart they are is measured on
              their silhouettes, row by row, and on the ink inside them, which is where a slashed zero differs.
"""
import numpy as np

from tools.lib.checks import Fault, Scored

PAIRS = ("Il", "I1", "l1", "O0", "5S", "8B", "2Z", "6b", "uv", "ce")
ALIKE = 0.10  # share of an x-height, taken as a mean over the rows either character reaches: Helvetica Neue's I and l
              # are under it, and it is why they are read for each other
ROWS = np.arange(-300, 901, 10.0)
MISSING = 0.35  # x-heights: how different a row is where only one of the two has ink
SCORED = {"lookalikes": Scored(4, "high"), "closest_pair": Scored(3, "high"), "mouths": Scored(3, "high", tuned=True)}


def apart(face, a, b):
    """How different two characters are, in x-heights per row. A proportional letter is measured from its own left edge,
    and a monospaced one from its cell's, which is how a reader sees them."""
    ga, gb = face.name(a), face.name(b)
    shift = (0, 0) if face.cls == "mono" else (face.bounds(ga)[0], face.bounds(gb)[0])
    (la, ra), (lb, rb) = ((side - by for side in face.profile(g, ROWS)) for g, by in zip((ga, gb), shift))
    ink = [np.array([sum(e - s for s, e in face.runs(g, y)) for y in ROWS]) for g in (ga, gb)]
    either, both = ~np.isnan(la) | ~np.isnan(lb), ~np.isnan(la) & ~np.isnan(lb)
    edge = (np.abs(la - lb) + np.abs(ra - rb)) / 2
    row = np.where(both, np.fmax(edge, np.abs(ink[0] - ink[1])), MISSING * face.xh)
    return float(np.mean(row[either]) / face.xh)


def mouth(face, c):
    """How open a letter's mouth is on its right side, in x-heights."""
    left, _, right, _ = face.bounds(face.name(c))
    runs = face.runs(face.name(c), left + 0.9 * (right - left), vertical=True)
    return max((b[0] - a[1] for a, b in zip(runs, runs[1:])), default=0.0) / face.xh


def faults(face):
    return [Fault("lookalike", pair, f"{far:.2f} x-heights apart") for pair in PAIRS if (far := apart(face, *pair)) < ALIKE]


def measure(face):
    far = [apart(face, *pair) for pair in PAIRS]
    return {"lookalikes": float(np.mean(far)), "closest_pair": min(far), "mouths": float(np.mean([mouth(face, c) for c in "ce"]))}
