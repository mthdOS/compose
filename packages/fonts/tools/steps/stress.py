"""Tilt the stress of the rounds, the same way in Sans and Serif.

In a monoline round the thin parts sit straight on top and bottom. A pen makes them lean: thinnest at one and
seven o'clock, thickest at ten and four. This slides the four extremes of each counter around the shape, as a
type designer would, so the tangents stay horizontal and vertical. The outer contour never moves, so spacing
and silhouette are untouched.

Mono's M, W and w carry four strokes in a cell made for two, and read darker than their neighbours. Their strokes are
drawn thinner here, and their two halves are made to mirror each other.

Run after base.py and serif.py, before soften.py (bun run build does all of them). Settings
are at the top of the file. Rewrites the roman files of all three families in place.
"""
import math
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.fonts import ROOT, each, font_paths, save

LEAN = 0.7     # how far the counter slides, as a share of the side stroke's thickness: 0 leaves the rounds as they are
LIMIT = 0.10    # ...but never more than this share of the counter's radius, so heavy weights stay open
# Glyphs to treat, and how. Grow this one family of letters at a time. An empty entry is a plain round: its counter is
# the narrowest contour and all four extremes move. Other keys:
#   contour: use this contour (by number) as the counter, when the narrowest one is not it.
#   move: move only these extremes (top, bottom, left, right). The others stay put, which keeps a stem straight.
#   limit: this glyph's own LIMIT. Letters with a bowl closed against a stem, or an open counter, need a gentler slide.
#   chain: for a letter with an open counter, as c has: (first, last, top, left, bottom) point numbers of the inner
#          edge. Its two ends are the terminals and stay where they are.
ROUNDS = {
    "o": {}, "b": {}, "d": {}, "p": {}, "q": {}, "O": {}, "Q": {},
    "a": {"contour": 1, "move": ("left", "bottom"), "limit": 0.06},
    "g": {"contour": 1, "limit": 0.06},
    "e": {"contour": 0, "move": ("top",), "limit": 0.06},
    "c": {"chain": (21, 37, 25, 29, 33), "limit": 0.06},
    "C": {"chain": (16, 34, 20, 25, 30), "limit": 0.06},
}
# Mono's outlines number their points differently: its e has the eye second, and its c and C chains sit elsewhere.
MONO = {**ROUNDS,
        "e": {**ROUNDS["e"], "contour": 1},
        "c": {"chain": (27, 63, 37, 45, 54), "limit": 0.06},
        "C": {"chain": (9, 43, 17, 26, 34), "limit": 0.06}}
CROWDED = {"M": 0.90, "W": 0.86, "w": 0.86}  # Mono's letters of four strokes, and how thick those are next to a stem
SNAP = 7  # units: their cuts this close to the baseline or the letter's top belong on it
MARK = "Stress tilted."
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}


def split(glyph):
    out, start = [], 0
    for end in glyph.endPtsOfContours:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def tilt(coords, flags, idx, thickness, move_only=("top", "bottom", "left", "right"), limit=None):
    """Move one counter's four extremes. Returns new coordinates for that contour's points."""
    pts = [coords[i] for i in idx]
    on = [k for k, i in enumerate(idx) if flags[i] & 1]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    rx, ry = (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2
    shift = min(LEAN * thickness, (limit or LIMIT) * min(rx, ry))
    # Extremes, found among the on-curve points.
    top = max(on, key=lambda k: pts[k][1])
    bottom = min(on, key=lambda k: pts[k][1])
    left = min(on, key=lambda k: pts[k][0])
    right = max(on, key=lambda k: pts[k][0])
    wanted = {"top": (top, (shift, 0)), "bottom": (bottom, (-shift, 0)),
              "left": (left, (0, shift)), "right": (right, (0, -shift))}
    move = {}
    for key, (k, delta) in wanted.items():  # an extreme that is not moved still anchors its stretch at zero
        if k not in move:
            move[k] = delta if key in move_only else (0, 0)
    n = len(pts)
    for k in list(move):  # the control points beside an extreme slide with it, or its tangent would break
        for j in ((k - 1) % n, (k + 1) % n):
            if j not in move and not flags[idx[j]] & 1:
                move[j] = move[k]
    order = sorted(move)  # anchors in contour order, so each stretch between two of them can be blended
    out = [list(p) for p in pts]
    for a, b in zip(order, order[1:] + [order[0] + n]):
        span = b - a
        (ax, ay), (bx, by) = move[a % n], move[b % n]
        for step in range(span):  # the far end belongs to the next stretch
            t = step / span
            k = (a + step) % n
            out[k][0] += ax + (bx - ax) * t
            out[k][1] += ay + (by - ay) * t
    return out


def counter(glyph, coords, contour=None):
    """The inner contour, and the side stroke's thickness around it."""
    idx = split(glyph)
    box = lambda c: (min(coords[i][0] for i in c), min(coords[i][1] for i in c),
                     max(coords[i][0] for i in c), max(coords[i][1] for i in c))
    width = lambda c: box(c)[2] - box(c)[0]
    outer = max(idx, key=width)
    if contour is not None:
        inner = idx[contour]
    else:
        # The counter is the biggest contour that sits inside the outline. Serifs are narrower, but they poke out
        # of it or sit in the stem, so "narrowest" would pick a serif.
        ox0, oy0, ox1, oy1 = box(outer)
        inside = [c for c in idx if c is not outer and box(c)[0] >= ox0 and box(c)[1] >= oy0
                  and box(c)[2] <= ox1 and box(c)[3] <= oy1]
        area = lambda c: width(c) * (box(c)[3] - box(c)[1])
        inner = max(inside, key=area)
    return inner, (width(outer) - width(inner)) / 2


def tilt_chain(coords, flags, spec, limit=None):
    """The same slide for an open counter. Returns {point number: new coordinates} for the chain."""
    first, last, top, left, bottom = spec
    thickness = coords[left][0] - min(x for x, _ in coords)
    ry = (coords[top][1] - coords[bottom][1]) / 2
    shift = min(LEAN * thickness, (limit or LIMIT) * ry)
    move = {first: (0, 0), top: (shift, 0), left: (0, shift), bottom: (-shift, 0), last: (0, 0)}
    for k in (top, left, bottom, first, last):  # control points beside an anchor slide with it: tangents stay put
        for j in (k - 1, k + 1):
            if first <= j <= last and j not in move and not flags[j] & 1:
                move[j] = move[k]
    order = sorted(move)
    out = {}
    for a, b in zip(order, order[1:]):
        (ax, ay), (bx, by) = move[a], move[b]
        for k in range(a, b):
            t = (k - a) / (b - a)
            out[k] = (coords[k][0] + ax + (bx - ax) * t, coords[k][1] + ay + (by - ay) * t)
    return out


def lighten(glyph, middle, stem, share):
    """Thin every stroke of a letter drawn in straight lines, keeping its height, its width and its level cuts, and make
    its halves mirror each other about `middle`."""
    pts = [tuple(map(float, p)) for p in glyph.coordinates]
    foot, head = min(y for _, y in pts), max(y for _, y in pts)
    pts = [(x, foot if y - foot < SNAP else head if head - y < SNAP else y) for x, y in pts]
    twin = [min(pts, key=lambda q: math.dist(q, (2 * middle - x, y))) for x, y in pts]
    pts = [((x + 2 * middle - tx) / 2, (y + ty) / 2) for (x, y), (tx, ty) in zip(pts, twin)]
    inset = stem * (1 - share) / 2
    lines = []  # every edge as (point, direction), the slanted and upright ones moved into the ink on their right
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        dx, dy = bx - ax, by - ay
        size = 0 if abs(dy) < 1 else inset / math.hypot(dx, dy)
        lines.append(((ax + dy * size, ay - dx * size), (dx, dy)))
    out = []
    for (p, u), (q, v) in zip(lines[-1:] + lines[:-1], lines):
        t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
        out.append((p[0] + u[0] * t, p[1] + u[1] * t))
    wide = (max(x for x, _ in pts) - middle) / (max(x for x, _ in out) - middle)
    glyph.coordinates = GlyphCoordinates([(round(middle + (x - middle) * wide), round(y)) for x, y in out])


def stress(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} already has its stress tilted: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font.get("gvar")
    if gvar is None:  # Mono is a single static weight: it is its own only master
        masters, rounds = {"regular": glyf}, MONO
        stem = [x for x, _ in glyf["H"].coordinates]
        for gname, share in CROWDED.items():
            lighten(glyf[gname], font["hmtx"][gname][0] / 2, sorted(set(stem))[1] - min(stem), share)
            glyf[gname].recalcBounds(glyf)
    else:
        masters, rounds = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
                           for key, w in WEIGHTS.items()}, ROUNDS
    for gname, spec in rounds.items():
        glyph = glyf[gname]
        shifted = {}
        for key, g in masters.items():
            coords = [(float(x), float(y)) for x, y in g[gname].coordinates]
            new = list(coords)
            if "chain" in spec:
                for i, p in tilt_chain(coords, list(g[gname].flags), spec["chain"], spec.get("limit")).items():
                    new[i] = p
            else:
                inner, thickness = counter(g[gname], coords, spec.get("contour"))
                moved = tilt(coords, list(g[gname].flags), inner, thickness,
                             spec.get("move", ("top", "bottom", "left", "right")), spec.get("limit"))
                for i, p in zip(inner, moved):
                    new[i] = tuple(p)
            shifted[key] = new
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in shifted["regular"]])
        glyph.recalcBounds(glyf)
        if gvar is None:
            continue
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        variations = []
        for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
            deltas = [(round(x) - round(x0), round(y) - round(y0))
                      for (x, y), (x0, y0) in zip(shifted[key], shifted["regular"])]
            variations.append(TupleVariation({"wght": axis}, deltas + list(old[axis].coordinates[-4:])))
        gvar.variations[gname] = variations
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {len(ROUNDS)} letters tilted (lean {LEAN}, limit {LIMIT})")


def main():
    each(stress, font_paths(italic=False))


if __name__ == "__main__":
    main()
