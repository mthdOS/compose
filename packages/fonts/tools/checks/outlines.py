"""Outlines: is every glyph drawn soundly, at every weight from Thin to Black?

  direction   A contour turns inside out.
  crossing    A contour crosses itself.
  hook        A curve runs past its end and turns back into it.
  smooth      A point that is smooth at Regular folds at another weight.
  jog         The outline steps where two overlapping pieces meet: a tick, a sliver or a knob.

This covers every glyph and every weight between the masters, not a sample (tools/lib/soundness.py says how), so it is
the slow one: `bun run check:fonts --quick` leaves it out.
"""
from multiprocessing import Pool

import numpy as np
from fontTools.ttLib import TTFont

from tools.lib.checks import Fault, Scored
from tools.lib.face import CHARACTERS
from tools.lib.fonts import at_weight, weights_of
from tools.lib.soundness import contours, crossing, faults as faults_between

FAR = 10.0  # units: a curve whose far point is further than this from every point on the outline has no extreme there
SCORED = {"unsound": Scored(1, "low")}


def between_masters(job):
    name, weights, shapes = job
    pairs = [(i, i + 1) for i in range(len(shapes) - 1)] or [(0, 0)]
    out = []
    for kind, (a, b), t, x, y, note in faults_between(shapes, pairs):
        weight = round(weights[a] + (weights[b] - weights[a]) * t)
        out.append(Fault(kind, name, f"at weight {weight}{', ' + note if note else ''}", x, y))
    return out


def whole(label, path, only=None):
    """Every fault of one file. `only` limits it to these characters."""
    weights = weights_of(label)
    masters = [at_weight(path, w)["glyf"] for w in weights]
    cmap = TTFont(path).getBestCmap()
    shown = {name: chr(code) for code, name in sorted(cmap.items(), reverse=True)}
    names = [cmap[ord(c)] for c in only if ord(c) in cmap] if only else masters[0].keys()
    jobs = [(shown.get(n, n), weights, [contours(m, n) for m in masters]) for n in names if masters[0][n].numberOfContours]
    with Pool() as pool:
        return [f for found in pool.imap(between_masters, jobs, chunksize=4) for f in found]


def measure(face):
    """The share of characters with a flaw, in any font at one weight: a contour that crosses itself, a scrap of outline,
    or a curve with no point at its extreme (which rasterisers need to place it on the pixel grid)."""
    flawed = 0
    for c in CHARACTERS:
        g = face.name(c)
        rings = face.contours(g)
        areas = [abs(np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1])) / 2 for r in rings]
        bare = 0
        for pieces, ring in zip(face.curves(g), rings) if len(face.curves(g)) == len(rings) else ():
            on = np.array([p[0] for p in pieces])
            bare += sum(np.abs(on[:, axis] - end(ring[:, axis])).min() > FAR for axis in (0, 1) for end in (np.min, np.max))
        flawed += bool(bare or min(areas) < 40 or any(len(crossing(r, r)) for r in rings))
    return {"unsound": flawed / len(CHARACTERS)}
