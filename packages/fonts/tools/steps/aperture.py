"""Open the apertures of c e s a g, the same way in Sans and Serif.

An aperture is the mouth of a letter: the gap between the two terminals of c, the opening of e, the ends of s.
Open mouths keep letters distinguishable at small sizes (c from o, e from o, a from o) and read as friendlier.
This pass cuts each terminal back along its own curve, so the stroke ends earlier and the mouth gets wider.
The cut edge is drawn straight between the two new ends, and nothing outside the terminals moves, so spacing is untouched.

Run after base.py and serif.py, before soften.py (bun run build does all of them). Settings are at
the top of the file. Rewrites the roman files of all three families in place.
"""
import math
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.strokes import lerp, pieces, quad, redraw, trace
from tools.lib.fonts import ROOT, each, font_paths, save

OPEN = 0.80  # how far each terminal is cut back, as a share of the stroke's thickness: 0 leaves the mouths as they are
MORE = {"e": 1.25}  # letters whose mouth is small to begin with are cut further: the e is the tightest
MIN_ANGLE = 82  # degrees: no terminal ends in a corner sharper than this, so none turns into a beak
MOST = 0.55     # no terminal loses more than this share of the curve that leads to it: inside a heavy c it is short
STAY = 700      # how strongly each terminal resists being cut shorter or longer than its nominal distance
GRID = [0.55 + 0.05 * i for i in range(0, 28)]  # cut distances tried, as a share of the nominal distance
MARK = "Apertures opened."
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}

# Each site is one mouth: (end a, its curve neighbour, the points from a to b that finish the stroke, end b, its curve
# neighbour).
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


def curve_to(ring, end, neighbour):
    """The curve that leads to a terminal's `end`: positions in the ring from the nearest on-curve point, where the
    curve is level or upright, to the end. `ring` is [(x, y, on, tag)]; the masters share its structure."""
    n = len(ring)
    at = next(k for k, p in enumerate(ring) if p[3] == end)
    step = 1 if ring[(at + 1) % n][3] == neighbour else -1
    path = [at, (at + step) % n]
    while not ring[path[-1]][2]:
        path.append((path[-1] + step) % n)
    return path[::-1]


def length(run):
    path = trace(run)
    return sum(math.dist(p[:2], q[:2]) for p, q in zip(path, path[1:]))


def cut_back(run, distance):
    """Where a curve ends when it is shortened by `distance`, and a point further back along its last direction."""
    path, distance = trace(run), min(distance, MOST * length(run))
    walked, last = 0.0, len(path) - 1
    while last > 1 and walked < distance:
        walked += math.dist(path[last][:2], path[last - 1][:2])
        last -= 1
    x, y, way = path[last]
    return (x, y), (x - 50 * math.cos(way), y - 50 * math.sin(way))


def corner(point, control, other):
    """Degrees between the cut edge (point -> other) and the outline running on from point toward its control."""
    ux, uy = other[0] - point[0], other[1] - point[1]
    vx, vy = control[0] - point[0], control[1] - point[1]
    return abs(math.degrees(math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)))


def choose(run_a, run_b, amount):
    """The cut distances for one mouth, as shares of the nominal one: as close to 1 as the corners allow."""
    ends_a = {f: cut_back(run_a, amount * f) for f in GRID}
    ends_b = {f: cut_back(run_b, amount * f) for f in GRID}
    best, pick = None, (1.0, 1.0)
    for fa, (pa, ca) in ends_a.items():
        for fb, (pb, cb) in ends_b.items():
            deficit = sum(max(0.0, MIN_ANGLE - corner(p, c, o)) ** 2 for p, c, o in ((pa, ca, pb), (pb, cb, pa)))
            cost = deficit + STAY * ((fa - 1) ** 2 + (fb - 1) ** 2)
            if best is None or cost < best:
                best, pick = cost, (fa, fb)
    return pick


def open_mouths(masters, gname, amounts):
    """Cut every mouth of the glyph, in all masters at once. `masters` maps each to its contours, [(x, y, on, tag)] with
    the base's point numbers as tags, and `amounts` to its nominal cut. Regular decides how far each terminal is cut and
    the others follow. Each terminal's curve is drawn again as far as the cut, with as many pieces in every master, and
    the cut edge runs straight between the two new ends."""
    keys = ["regular", "thin", "black"]
    for a, a_nb, cut, b, b_nb in SITES[gname]:
        k = next(k for k, ring in enumerate(masters["regular"]) if any(p[3] == a for p in ring))
        rings = [masters[key][k] for key in keys]
        away = [amounts[key] for key in keys]
        path_a, path_b = (curve_to(rings[0], end, nb) for end, nb in ((a, a_nb), (b, b_nb)))
        run = lambda ring, path: pieces([ring[i][:3] for i in path])
        fa, fb = choose(run(rings[0], path_a), run(rings[0], path_b), away[0])
        for key, ring, amount in zip(keys, rings, away):
            drawn_a, drawn_b = (redraw(r, min(amount * f, MOST * length(r)), max(2, len(r)))
                                for r, f in ((run(ring, path_a), fa), (run(ring, path_b), fb)))
            # path_a comes to the mouth the way the outline runs, path_b goes against it
            n = len(ring)
            rest = [ring[(path_b[0] + i) % n] for i in range((path_a[0] - path_b[0]) % n + 1)]
            tagged = lambda pts: [(*p, None) for p in pts]
            masters[key][k] = rest + tagged(drawn_a) + tagged(drawn_b[::-1])


# Mono draws its curves as short quadratics with explicit on-curve points, so a cut runs over several of them. It is
# one static weight, with no masters to keep in step, so its terminals are trimmed and redrawn outright. A site is
# the straight end of a terminal: (a, b), the base's point numbers where the curve meets the end and leaves it.
# Mono's s is not cut: its terminals already end about as steeply as the S's (24 against 18 degrees off horizontal), and
# every cut turns them flatter (37 to 41 degrees), until the s no longer reads as the small S.
MONO_SITES = {"c": [(26, 27), (63, 64)], "e": [(43, 44)], "a": [(17, 18)], "g": [(62, 0)]}
MONO_OPEN = 1.35  # the same as OPEN, for Mono: its letters fill a cell, and their terminals run further round
MONO_MORE = {"e": 0.7}  # Mono's e starts out more open than Sans's: this cut leaves the same mouth, measured across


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
            open_static(glyf[gname], glyf, gname, MONO_OPEN * MONO_MORE.get(gname, 1) * thickness(glyf["o"]))
        finish(font, path, MONO_SITES)
        return
    masters = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
               for key, w in WEIGHTS.items()}
    heft = {key: thickness(g["o"]) for key, g in masters.items()}
    # A heavy weight is not cut back in proportion to its stroke: that would take most of a terminal away.
    eased = {key: heft["regular"] * (h / heft["regular"]) ** 0.5 for key, h in heft.items()}
    for gname in SITES:
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        outlines = {key: [[(float(g[gname].coordinates[i][0]), float(g[gname].coordinates[i][1]), g[gname].flags[i] & 1, i)
                           for i in ring] for ring in split(g[gname])] for key, g in masters.items()}
        open_mouths(outlines, gname, {key: OPEN * MORE.get(gname, 1) * h for key, h in eased.items()})
        points = {key: [p for ring in rings for p in ring] for key, rings in outlines.items()}
        glyph = glyf[gname]
        overlap = glyph.flags[0] & 0x40
        glyph.coordinates = GlyphCoordinates([(round(p[0]), round(p[1])) for p in points["regular"]])
        glyph.flags = bytearray(p[2] for p in points["regular"])
        glyph.flags[0] |= overlap
        ends, total = [], -1
        for ring in outlines["regular"]:
            total += len(ring)
            ends.append(total)
        glyph.endPtsOfContours = ends
        glyph.recalcBounds(glyf)
        variations = []
        for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
            deltas = [(round(p[0]) - round(q[0]), round(p[1]) - round(q[1]))
                      for p, q in zip(points[key], points["regular"])]
            variations.append(TupleVariation({"wght": axis}, deltas + list(old[axis].coordinates[-4:])))
        gvar.variations[gname] = variations
    finish(font, path, SITES)


def finish(font, path, sites):
    for rec in [r for r in font["name"].names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {len(sites)} letters opened (open {OPEN})")


def main():
    each(aperture, font_paths(italic=False))


if __name__ == "__main__":
    main()
