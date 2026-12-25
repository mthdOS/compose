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
the top of the file. Rewrites the roman files of all three families in place.
"""
import math
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
OPEN = 1.35  # how far each terminal is cut back, as a share of the stroke's thickness: 0 leaves the mouths as they are
MORE = {"e": 1.7}  # letters whose mouth is small to begin with are cut further: the e is the tightest
MIN_ANGLE = 82  # degrees: no terminal ends in a corner sharper than this, so none turns into a beak
STAY = 700      # how strongly each terminal resists being cut shorter or longer than its nominal distance
GRID = [0.55 + 0.05 * i for i in range(0, 28)]  # cut distances tried, as a share of the nominal distance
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


def corner(point, control, other):
    """Degrees between the cut edge (point -> other) and the outline running on from point toward its control."""
    ux, uy = other[0] - point[0], other[1] - point[1]
    vx, vy = control[0] - point[0], control[1] - point[1]
    return abs(math.degrees(math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)))


def choose(coords, ring_of, site, amount):
    """The cut distances for one mouth, as shares of the nominal one: as close to 1 as the corners allow."""
    a, a_nb, _, b, b_nb = site
    ends_a = {f: cut_back(coords, ring_of[a], a, a_nb, amount * f) for f in GRID}
    ends_b = {f: cut_back(coords, ring_of[b], b, b_nb, amount * f) for f in GRID}
    best, pick = None, (1.0, 1.0)
    for fa, (pa, ca) in ends_a.items():
        for fb, (pb, cb) in ends_b.items():
            deficit = sum(max(0.0, MIN_ANGLE - corner(p, c, o)) ** 2 for p, c, o in ((pa, ca, pb), (pb, cb, pa)))
            cost = deficit + STAY * ((fa - 1) ** 2 + (fb - 1) ** 2)
            if best is None or cost < best:
                best, pick = cost, (fa, fb)
    return pick


def open_mouths(coords, glyph, gname, amount, shares=None):
    """Cut every mouth of the glyph. `shares` (one pair per mouth) comes from the Regular master so all weights agree."""
    new = list(coords)
    rings = split(glyph)
    ring_of = {p: r for r in rings for p in r}
    chosen = []
    for n, site in enumerate(SITES[gname]):
        a, a_nb, cut, b, b_nb = site
        fa, fb = shares[n] if shares else choose(coords, ring_of, site, amount)
        chosen.append((fa, fb))
        moved = {}
        for end, nb, f in ((a, a_nb, fa), (b, b_nb, fb)):
            point, control = cut_back(coords, ring_of[end], end, nb, amount * f)
            moved[end], moved[nb] = point, control
        for p, q in moved.items():
            new[p] = q
        for k, p in enumerate(cut):  # the cut edge runs straight between its two ends, with no bend or nick
            new[p] = lerp(moved[a], moved[b], (k + 1) / (len(cut) + 1))
    return new, chosen


# Mono draws its curves as short quadratics with explicit on-curve points, so a cut runs over several of them. It is
# one static weight, with no masters to keep in step, so its terminals are trimmed and redrawn outright. A site is
# the straight end of a terminal: (a, b), the base's point numbers where the curve meets the end and leaves it.
# Mono's s is not cut: its terminals already end about as steeply as the S's (24 against 18 degrees off horizontal), and
# every cut turns them flatter (37 to 41 degrees), until the s no longer reads as the small S.
MONO_SITES = {"c": [(26, 27), (63, 64)], "e": [(43, 44)], "a": [(17, 18)], "g": [(62, 0)]}
MONO_MORE = {"e": 0.7}  # Mono's e starts out more open than Sans's: this cut leaves the same mouth, measured across


def quad(p0, c, p1, t):
    return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1])


def explicit(ring):
    """A contour [(x, y, on, tag)] with every implied on-curve point written out; tags of new points are None."""
    out = []
    for k, p in enumerate(ring):
        q = ring[k - 1]
        if not p[2] and not q[2]:
            out.append(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1, None))
        out.append(p)
    return out


def trim(path, distance):
    """Shorten an open path [(x, y, on, tag)] that starts on an on-curve point by `distance` along it, from its start.
    Returns (head, i): the shortened path is head + path[i:], where head is the new end and, if it lands in a curve,
    that curve's new control point."""
    i, left = 0, distance
    while True:
        p0 = path[i]
        if path[i + 1][2]:  # a straight piece
            p1 = path[i + 1]
            length = math.dist(p0[:2], p1[:2])
            if left < length:
                return [(*lerp(p0[:2], p1[:2], left / length), 1, None)], i + 1
            i, left = i + 1, left - length
            continue
        c, p1 = path[i + 1], path[i + 2]
        steps = [quad(p0, c, p1, k / 64) for k in range(65)]
        walked = 0.0
        for k in range(1, 65):
            walked += math.dist(steps[k - 1], steps[k])
            if walked >= left:
                t = k / 64
                return [(*quad(p0, c, p1, t), 1, None), (*lerp(c[:2], p1[:2], t), 0, None)], i + 2
        i, left = i + 2, left - walked


def open_static(glyph, glyf, gname, amount):
    """Cut back both ends of each of the glyph's mouths, as far as the corners allow, and redraw the outline."""
    rings = []
    for r in split(glyph):
        rings.append([(*glyph.coordinates[i], glyph.flags[i] & 1, i) for i in r])
    for a, b in MONO_SITES[gname]:
        n_ring = next(n for n, r in enumerate(rings) if any(p[3] == b for p in r))
        ring = explicit(rings[n_ring])
        k = next(j for j, p in enumerate(ring) if p[3] == b)
        path = ring[k:] + ring[:k]  # starts at b, runs round the letter and ends at a; a -> b is the cut edge
        assert path[-1][3] == a, (gname, a, b)
        rev = path[::-1]

        def cuts(fa, fb):
            head_b, i_b = trim(path, amount * fb)
            head_a, i_a = trim(rev, amount * fa)
            along_b = head_b[1] if len(head_b) > 1 else path[i_b]
            along_a = head_a[1] if len(head_a) > 1 else rev[i_a]
            return head_b, i_b, head_a, i_a, along_b, along_a

        best = None
        for fa in GRID:
            for fb in GRID:
                head_b, _, head_a, _, along_b, along_a = cuts(fa, fb)
                deficit = (max(0.0, MIN_ANGLE - corner(head_b[0][:2], along_b[:2], head_a[0][:2])) ** 2
                           + max(0.0, MIN_ANGLE - corner(head_a[0][:2], along_a[:2], head_b[0][:2])) ** 2)
                cost = deficit + STAY * ((fa - 1) ** 2 + (fb - 1) ** 2)
                if best is None or cost < best[0]:
                    best = (cost, fa, fb)
        head_b, i_b, head_a, i_a, _, _ = cuts(best[1], best[2])
        assert i_b < len(path) - i_a, (gname, "the two cuts meet")
        rings[n_ring] = head_b + path[i_b:len(path) - i_a] + head_a[::-1]
    coords, flags, ends = [], [], []
    for r in rings:
        for x, y, on, _ in r:
            coords.append((round(x), round(y)))
            flags.append(on)
        ends.append(len(coords) - 1)
    glyph.coordinates = GlyphCoordinates(coords)
    glyph.flags = bytearray(flags)
    glyph.endPtsOfContours = ends
    glyph.numberOfContours = len(ends)
    glyph.recalcBounds(glyf)


def aperture(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} already has open apertures: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font.get("gvar")
    if gvar is None:  # Mono: one static weight
        for gname in MONO_SITES:
            open_static(glyf[gname], glyf, gname, OPEN * MONO_MORE.get(gname, 1) * thickness(glyf["o"]))
        finish(font, path, MONO_SITES)
        return
    masters = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
               for key, w in WEIGHTS.items()}
    heft = {key: thickness(g["o"]) for key, g in masters.items()}
    for gname in SITES:
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        shifted, shares = {}, None
        for key in ("regular", "thin", "black"):  # Regular decides how far each terminal is cut; the others follow
            g = masters[key]
            coords = [(float(x), float(y)) for x, y in g[gname].coordinates]
            # A heavy weight is not cut back in proportion to its stroke: that would take most of a terminal away.
            eased = heft["regular"] * (heft[key] / heft["regular"]) ** 0.5
            shifted[key], chosen = open_mouths(coords, g[gname], gname, OPEN * MORE.get(gname, 1) * eased, shares)
            shares = shares or chosen
        glyph = glyf[gname]
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in shifted["regular"]])
        glyph.recalcBounds(glyf)
        variations = []
        for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
            deltas = [(round(x) - round(x0), round(y) - round(y0))
                      for (x, y), (x0, y0) in zip(shifted[key], shifted["regular"])]
            variations.append(TupleVariation({"wght": axis}, deltas + list(old[axis].coordinates[-4:])))
        gvar.variations[gname] = variations
    finish(font, path, SITES)


def finish(font, path, sites):
    for rec in [r for r in font["name"].names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0] + "-Variable.woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {len(sites)} letters opened (open {OPEN})")


for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
    for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
        if "Italic" not in path.stem:
            aperture(path)
