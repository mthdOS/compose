"""Make the masters of a variable font agree on how their outline points are numbered.

The base's italic X, Ẋ and a few other glyphs number the heavy master's points differently from the Regular master's
(one extra straight point, and a different starting corner), so every weight between the masters folds in on itself.
`repair` drops the redundant straight point and turns the heavy master's contour so the points match."""
import math

from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables._g_v_a_r import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont


EDGE = 60       # edges shorter than this say nothing about which way a stroke runs
TURN = 50       # degrees: an edge that turns more than this between masters means the points are not matched
STRAIGHT = 4    # degrees: an on-curve point that bends the outline less than this adds nothing but an index


def turn(a, b):
    return abs((math.degrees(math.atan2(*a[::-1])) - math.degrees(math.atan2(*b[::-1])) + 180) % 360 - 180)


def mismatch(rows, other):
    """How many long straight edges of this contour run a different way in the other master."""
    count, n = 0, len(rows)
    for i in range(n):
        (x0, y0, a), (x1, y1, b) = rows[i], rows[(i + 1) % n]
        (u0, v0, c), (u1, v1, d) = other[i], other[(i + 1) % n]
        if a and b and c and d:
            e, f = (x1 - x0, y1 - y0), (u1 - u0, v1 - v0)
            if math.hypot(*e) > EDGE and math.hypot(*f) > EDGE and turn(e, f) > TURN:
                count += 1
    return count


def straight(rows):
    n, found = len(rows), []
    for i, (x, y, on) in enumerate(rows):
        (px, py, a), (nx, ny, b) = rows[i - 1], rows[(i + 1) % n]
        if on and a and b and turn((x - px, y - py), (nx - x, ny - y)) < STRAIGHT:
            found.append(i)
    return found


def renumber(regular, other):
    """Drop one redundant straight point from each contour and turn `other` around so its points follow the Regular
    master's. Returns (indices to drop, start offset) for a contour that needs it, None when it is already matched
    or when no such renumbering makes the two agree."""
    if len(regular) != len(other) or mismatch(regular, other) == 0:
        return None
    best = None
    for drop_r in [None, *straight(regular)]:
        for drop_o in [None, *straight(other)]:
            if (drop_r is None) != (drop_o is None):
                continue
            r = [p for i, p in enumerate(regular) if i != drop_r]
            o = [p for i, p in enumerate(other) if i != drop_o]
            for shift in range(len(o)):
                turned = o[shift:] + o[:shift]
                if [p[2] for p in turned] != [p[2] for p in r]:
                    continue
                score = (mismatch(r, turned), sum(abs(p[0] - q[0]) + abs(p[1] - q[1]) for p, q in zip(r, turned)))
                if best is None or score < best[0]:
                    best = (score, drop_r, drop_o, shift)
    if best is None or best[0][0]:
        return None
    return best[1:]


def contours(glyph, glyf):
    """The glyph's contours as lists of (x, y, on-curve)."""
    coords, ends, flags = glyph.getCoordinates(glyf)
    rows, start = [], 0
    for end in ends:
        rows.append([(x, y, flags[i] & 1) for i, (x, y) in enumerate(coords[start:end + 1], start)])
        start = end + 1
    return rows


def repair(font):
    """Renumber the outline points of glyphs whose masters disagree. Returns the names it changed."""
    if "gvar" not in font or "wght" not in {a.axisTag for a in font["fvar"].axes}:
        return []
    axes = {a.axisTag: a for a in font["fvar"].axes}
    pins = {tag: a.defaultValue for tag, a in axes.items()}
    thin, heavy = (instantiateVariableFont(font, {**pins, "wght": axes["wght"].minValue if k == 0 else axes["wght"].maxValue},
                                           inplace=False) for k in (0, 1))
    glyf, gvar = font["glyf"], font["gvar"]
    fixed = []
    for name in font.getGlyphOrder():
        glyph = glyf[name]
        if glyph.isComposite() or not glyph.numberOfContours or name not in gvar.variations:
            continue
        tuples = gvar.variations[name]
        if {tuple(t.axes) for t in tuples} != {("wght",)}:
            continue
        base = contours(glyph, glyf)
        light, black = contours(thin["glyf"][name], thin["glyf"]), contours(heavy["glyf"][name], heavy["glyf"])
        plan = [renumber(r, b) for r, b in zip(base, black)]
        if not any(plan):
            continue
        new, ok = [], True
        for r, t, b, step in zip(base, light, black, plan):
            if step is not None:
                drop_r, drop_b, shift = step
                r = [p for i, p in enumerate(r) if i != drop_r]
                t = [p for i, p in enumerate(t) if i != drop_r]
                b = [p for i, p in enumerate(b) if i != drop_b]
                b = b[shift:] + b[:shift]
                ok &= mismatch(r, t) == 0 and mismatch(r, b) == 0
            new.append((r, t, b))
        if not ok:
            continue
        rows = [[p for c in new for p in c[k]] for k in range(3)]
        ends, total = [], -1
        for c in new:
            total += len(c[0])
            ends.append(total)
        fresh = Glyph()
        fresh.numberOfContours = len(ends)
        fresh.coordinates = GlyphCoordinates([(x, y) for x, y, _ in rows[0]])
        fresh.flags = bytearray(on for _, _, on in rows[0])
        fresh.endPtsOfContours = ends
        fresh.program = ttProgram.Program()
        fresh.program.fromBytecode(b"")
        fresh.recalcBounds(glyf)
        phantoms = {tuple(t.axes["wght"]): t.coordinates[-4:] for t in tuples}
        glyf[name] = fresh
        gvar.variations[name] = [
            TupleVariation({"wght": key}, [(round(x - x0), round(y - y0)) for (x, y, _), (x0, y0, _) in zip(rowset, rows[0])]
                           + list(phantoms[key]))
            for key, rowset in (((-1.0, -1.0, 0.0), rows[1]), ((0.0, 1.0, 1.0), rows[2]))]
        fixed.append(name)
    return fixed
