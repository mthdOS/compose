#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Open the apertures of c e s a g, the same way in Sans and Serif.

An aperture is the mouth of a letter: the gap between the two terminals of c, the opening of e, the ends of s.
Open mouths keep letters distinguishable at small sizes (c from o, e from o, a from o) and read as friendlier.
This pass cuts each terminal back along its own curve, so the stroke ends earlier and the mouth gets wider.
The cut edge is drawn straight between the two new ends, and nothing outside the terminals moves, so spacing is untouched.

Run after import-base.py and draw-serif.py, before soften.py (bun run build does all of them). Settings are at
the top of the file. Rewrites fonts/ComposeSans and ComposeSerif roman files in place.
"""
import math
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
OPEN = 1.0  # how far each terminal is cut back, as a share of the stroke's thickness: 0 leaves the mouths as they are
MORE = {"e": 1.7}  # letters whose mouth is small to begin with are cut further: the e is the tightest
MARK = "Apertures opened."
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}

# Each site is one mouth: (end a, its curve neighbour, cut points from a to b, end b, its curve neighbour).
# Indices are the point numbers in the base outlines, which Serif keeps for these glyphs.
SITES = {
    "c": [(16, 15, [17, 18, 19, 20], 21, 22), (37, 36, [], 0, 1)],
    "e": [(37, 36, [38, 39, 40, 41], 9, 10)],
    "s": [(23, 22, [24, 25], 26, 27), (52, 51, [53, 54], 0, 1)],
    "a": [(17, 16, [], 18, 19)],
    "g": [(38, 37, [], 0, 1)],
}


def split(glyph):
    out, start = [], 0
    for end in glyph.endPtsOfContours:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def thickness(glyph):
    """Side stroke thickness of the o: how heavy this master is."""
    coords = glyph.coordinates
    widths = sorted(max(coords[i][0] for i in c) - min(coords[i][0] for i in c) for c in split(glyph))
    return (widths[-1] - widths[0]) / 2


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def cut_back(coords, ring, end, neighbour, distance):
    """Where `end` goes when its curve is shortened by `distance`, and where its control point goes.

    `ring` is the contour's point numbers in order. The last quadratic before `end` runs from `start` through
    the control point (the neighbour) to `end`; cutting it at parameter t keeps its start and slides the end
    along the curve.
    """
    n = len(ring)
    pos = {p: k for k, p in enumerate(ring)}
    step = (pos[neighbour] - pos[end]) % n
    step = 1 if step == 1 else -1
    beyond = ring[(pos[neighbour] + step) % n]
    control, last = coords[neighbour], coords[end]
    start = lerp(coords[beyond], control, 0.5)  # an off-curve neighbour implies an on-curve point midway
    point = lambda t: (
        (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t * t * last[0],
        (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t * t * last[1],
    )
    walked, previous, t = 0.0, last, 1.0
    for i in range(1, 401):
        t = 1 - i / 400
        here = point(t)
        walked += math.dist(previous, here)
        previous = here
        if walked >= distance:
            break
    return point(t), lerp(start, control, t)


def open_mouths(coords, glyph, gname, amount):
    new = list(coords)
    rings = split(glyph)
    ring_of = {p: r for r in rings for p in r}
    for a, a_nb, cut, b, b_nb in SITES[gname]:
        moved = {}
        for end, nb in ((a, a_nb), (b, b_nb)):
            point, control = cut_back(coords, ring_of[end], end, nb, amount)
            moved[end], moved[nb] = point, control
        for p, q in moved.items():
            new[p] = q
        for k, p in enumerate(cut):  # the cut edge runs straight between its two ends, with no bend or nick
            new[p] = lerp(moved[a], moved[b], (k + 1) / (len(cut) + 1))
    return new


def aperture(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} already has open apertures: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font["gvar"]
    masters = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
               for key, w in WEIGHTS.items()}
    heft = {key: thickness(g["o"]) for key, g in masters.items()}
    for gname in SITES:
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        shifted = {}
        for key, g in masters.items():
            coords = [(float(x), float(y)) for x, y in g[gname].coordinates]
            # A heavy weight is not cut back in proportion to its stroke: that would take most of a terminal away.
            eased = heft["regular"] * (heft[key] / heft["regular"]) ** 0.5
            shifted[key] = open_mouths(coords, g[gname], gname, OPEN * MORE.get(gname, 1) * eased)
        glyph = glyf[gname]
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in shifted["regular"]])
        glyph.recalcBounds(glyf)
        variations = []
        for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
            deltas = [(round(x) - round(x0), round(y) - round(y0))
                      for (x, y), (x0, y0) in zip(shifted[key], shifted["regular"])]
            variations.append(TupleVariation({"wght": axis}, deltas + list(old[axis].coordinates[-4:])))
        gvar.variations[gname] = variations
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0] + "-Variable.woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {len(SITES)} letters opened (open {OPEN})")


for family in ("ComposeSans", "ComposeSerif"):
    for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
        if "Italic" not in path.stem:
            aperture(path)
