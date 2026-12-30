"""Move every point that misses the family's mask by a little onto it.

mask.py says what the mask is: the baseline and the other lines letters stand on and reach to, the thickness of their
bars, and the slant. The base and the passes before this one leave some points a few units off: a crossbar four units
above the x-height, an edge one unit off upright, a round that stops short of its neighbours' overshoot. Here, in each
master:

  * a straight edge a unit or two off level or off the slant is made level or put on the slant.
  * a flat edge or the top or bottom of a curve that nearly meets a line of the mask is put on it, with its handles.
  * a level bar nearly as thick as the family's bars is given their thickness, by moving the edge that is not on a line,
    and a stem nearly as wide as its stems is given their width, by moving both its edges.
  * an edge shorter than mask.SPECK is closed up, and a spike with no width is pulled in.
  * a curve that bends the other way for a moment is drawn straight there.
  * where two pieces of a curve meet at a slight angle, their handles are lined up.
  * where rounding to whole units leaves such a bend, a point is moved by one unit.

Nothing moves further than mask.NEAR. mask.py checks the finished fonts for what is left.

Run after fair.py and before accents.py, which copies these letters into the accented ones (bun run build does all of
them). Rewrites all three families in place.
"""
import math
import sys
import unicodedata

import numpy as np
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib import mask
from tools.steps.harmonize import align, drawn, settle, slips

from tools.lib.fonts import ROOT, each, font_paths, save
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}
AXES = {"thin": (-1.0, -1.0, 0.0), "black": (0.0, 1.0, 1.0)}
SAME = 0.6        # units: points this close in height are on one level
OVERSHOOT = 8.0   # units: a round that stops this short of the line round forms reach to, past the flat one, goes on to it
RIPPLE = 2.4      # units: a curve that winds this little about its chord is meant to be straight
SHORT = 30.0      # units: a chain of curves this short or shorter is drawn as one curve where it is lumpy
MARK = "Points set on the mask."


def rings_of(ends):
    out, start = [], 0
    for end in ends:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def level_run(pts, ring, k):
    """The neighbours of ring position k that lie on its level, k included: an edge's two ends, an extreme's handles."""
    n, y = len(ring), pts[ring[k]][1]
    run = [k]
    for step in (-1, 1):
        j = k + step
        while abs(pts[ring[j % n]][1] - y) < SAME and len(run) < n:
            run.append(j % n)
            j += step
    return run


def true_edges(pts, flags, rings, slant, lines):
    """Make level what is nearly level, and upright (or slanted, as the font is) what nearly is."""
    for ring in rings:
        n = len(ring)
        for k in range(n):
            i, j = ring[k], ring[(k + 1) % n]
            if not (flags[i] & 1 and flags[j] & 1):
                continue
            dx, dy = pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]
            lean = dx - dy * slant
            if 0.01 < abs(dy) <= mask.OFF and abs(dx) > max(2 * mask.FLAT, 4 * abs(dy)):
                y = min(lines + [(pts[i][1] + pts[j][1]) / 2], key=lambda v: abs(v - pts[i][1]) + abs(v - pts[j][1]) + (v not in lines))
                for at, p in ((k, i), ((k + 1) % n, j)):
                    for q in level_run(pts, ring, at):
                        pts[ring[q]] = (pts[ring[q]][0], round(y))
            elif abs(dy) > 2 * mask.FLAT and 0.01 < abs(lean) <= mask.OFF * (1.5 if slant else 1):
                line = ((pts[i][0] - pts[i][1] * slant) + (pts[j][0] - pts[j][1] * slant)) / 2
                for p in (i, j):
                    pts[p] = (line + pts[p][1] * slant, pts[p][1])


def meet_lines(pts, flags, rings, lines):
    """Put the flat edges and the curves' tops and bottoms that nearly meet a line of the mask on it."""
    shape = [(np.array([pts[i] for i in r], float), np.array([flags[i] & 1 for i in r], bool)) for r in rings]
    polys = [mask.flatten(mask.segments(p[None], on))[0] for p, on in shape]
    both = lines["flat"] + lines["round"]
    moves = {}
    short = lambda y: [r for r in lines["round"] if abs(y - r) <= OVERSHOOT
                       and any(abs(y - f) <= mask.NEAR and min(r, f) < y < max(r, f) for f in lines["flat"])]
    for x, y, how in mask.level_places(shape, polys):
        target = (mask.slight(y, lines["flat"], 0.3, lambda t: mask.NEAR) if how == "flat" else
                  (short(y) or [mask.slight(y, both, 0.3, lambda t: mask.NEAR)])[0])
        if target is None or (how == "flat" and mask.slight(y, both, 0.3, lambda t: mask.NEAR) is None):
            continue
        for ring in rings:
            for i in ring:
                near = math.dist(pts[i], (x, y)) < 1 or (abs(pts[i][1] - y) < SAME and beside(pts, ring, i, x))
                if near:
                    moves[i] = target
    for i, y in moves.items():
        pts[i] = (pts[i][0], y)
    return set(moves)


def beside(pts, ring, i, x):
    """Whether x lies between point i and one of its neighbours on the same level: i is a handle or an end there."""
    k = ring.index(i)
    return any(abs(pts[q][1] - pts[i][1]) < 2 * SAME and min(pts[q][0], pts[i][0]) - 1 <= x <= max(pts[q][0], pts[i][0]) + 1
               for q in (ring[k - 1], ring[(k + 1) % len(ring)]))


def even_stems(pts, flags, rings, lines, slant):
    """Give a stem that is nearly as wide as the family's stems their width. An edge that also bounds a stem of the right
    width stays where it is: n's stem is narrower above the shoulder, on its right side only."""
    shape = [(np.array([pts[i] for i in r], float), np.array([flags[i] & 1 for i in r], bool)) for r in rings]
    polys = [mask.flatten(mask.segments(p[None], on))[0] for p, on in shape]
    lean = lambda i: pts[i][0] - pts[i][1] * slant
    stems = [(wide, x - y * slant) for wide, x, y in mask.pairs_across(mask.straight_edges(shape, polys), 0, slant)]
    fits = lambda wide: min((abs(wide - t) for t in lines["stem"]), default=9.0) <= 0.6
    right = [middle + side * wide / 2 for wide, middle in stems if fits(wide) for side in (-1, 1)]
    moves = {}
    for wide, middle in stems:
        want = mask.slight(wide, lines["stem"], 0.6, lambda w: mask.STEM_NEAR * w)
        if want is None:
            continue
        extra, ends = want - wide, (middle - wide / 2, middle + wide / 2)
        stay = [any(abs(at - x) < 2 * SAME for x in right) for at in ends]
        if all(stay):
            continue
        shares = (0, extra) if stay[0] else (-extra, 0) if stay[1] else (-(extra // 2), extra - extra // 2)
        for at, by in zip(ends, shares):
            for ring in rings:
                for k, i in enumerate(ring):
                    near = [q for q in (ring[k - 1], ring[(k + 1) % len(ring)]) if abs(lean(q) - at) < 2 * SAME]
                    if by and abs(lean(i) - at) < 2 * SAME and near:
                        moves[i] = by
    for i, by in moves.items():
        pts[i] = (pts[i][0] + by, pts[i][1])


def even_bars(pts, flags, rings, lines):
    """Give a level bar that is nearly as thick as the family's bars their thickness."""
    shape = [(np.array([pts[i] for i in r], float), np.array([flags[i] & 1 for i in r], bool)) for r in rings]
    polys = [mask.flatten(mask.segments(p[None], on))[0] for p, on in shape]
    fixed = lines["flat"]
    for thick, x, middle in mask.pairs_across(mask.straight_edges(shape, polys), 1, 0):
        want = mask.slight(thick, lines["bar"], 0.6, lambda w: mask.STEM_NEAR * w)
        if want is None:
            continue
        low, high = middle - thick / 2, middle + thick / 2
        on_low, on_high = (min(abs(v - t) for t in fixed) <= mask.ON for v in (low, high))
        extra = want - thick
        down, up = (0, extra) if on_low else (extra, 0) if on_high else (extra // 2, extra - extra // 2)
        moves = []
        for ring in rings:
            for k, i in enumerate(ring):
                for at, by in ((low, -down), (high, up)):
                    if abs(pts[i][1] - at) < SAME and len(level_run(pts, ring, k)) > 1:
                        moves.append((i, by))
        for i, by in moves:
            pts[i] = (pts[i][0], pts[i][1] + by)


def close_specks(pts, flags, rings):
    """Close up edges too short to see, which only show as a nick."""
    for ring in rings:
        for k in range(len(ring)):
            i, j = ring[k], ring[(k + 1) % len(ring)]
            if flags[i] & 1 and flags[j] & 1 and 0.01 < math.dist(pts[i], pts[j]) < mask.SPECK:
                pts[i] = pts[j] = (round((pts[i][0] + pts[j][0]) / 2), round((pts[i][1] + pts[j][1]) / 2))


def close_spurs(pts, flags, rings):
    """Pull in a point the outline runs out to and doubles straight back from: a spike with no width."""
    for ring in rings:
        n = len(ring)
        for k, i in enumerate(ring):
            if not flags[i] & 1:
                continue
            before, after = (next((pts[ring[(k + step * q) % n]] for q in range(1, n)
                                   if math.dist(pts[ring[(k + step * q) % n]], pts[i]) > 0.7), None) for step in (-1, 1))
            if before is None or abs(mask.turn((pts[i][0] - before[0], pts[i][1] - before[1]),
                                               (after[0] - pts[i][0], after[1] - pts[i][1]))) < mask.SPUR:
                continue
            pts[i] = min(before, after, key=lambda q: math.dist(q, pts[i]))


def iron(pts, flags, rings):
    """Straighten the short stretch where a curve turns back on itself by a few degrees: a lump in one round. True if
    there was one."""
    found = False
    for ring in rings:
        n = len(ring)
        turns = []  # (position of a control point, degrees, length of its curve)
        for k, i in enumerate(ring):
            if flags[i] & 1:
                turns.append((k, None, 0))
                continue
            a, b = (pts[q] if flags[q] & 1 else ((pts[q][0] + pts[i][0]) / 2, (pts[q][1] + pts[i][1]) / 2)
                    for q in (ring[k - 1], ring[(k + 1) % n]))
            if math.dist(a, pts[i]) > 0.7 and math.dist(b, pts[i]) > 0.7:
                turns.append((k, mask.turn((pts[i][0] - a[0], pts[i][1] - a[1]), (b[0] - pts[i][0], b[1] - pts[i][1])), math.dist(a, b)))
        curves = [t for t in turns if t[1] is not None]
        for m, (k, degrees, length) in enumerate(curves):
            before, after = curves[m - 1], curves[(m + 1) % len(curves)]
            if (mask.WAVE / 2 < abs(degrees) < mask.SWELL and length > mask.LENGTH / 2 and before[1] * degrees < 0 > after[1] * degrees
                    and min(abs(before[1]), abs(after[1])) > abs(degrees) and (k - before[0]) % n <= 2 and (after[0] - k) % n <= 2):
                a, p, b = pts[ring[k - 1]], pts[ring[k]], pts[ring[(k + 1) % n]]
                along = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / math.dist(a, b) ** 2
                pts[ring[k]] = (a[0] + along * (b[0] - a[0]), a[1] + along * (b[1] - a[1]))
                found = True
    return found


def redraw_lumps(pts, flags, rings):
    """Where a wave is left in a chain of short curves (the underside of Mono's j), draw the chain as one curve: from
    where it leaves the long curve before it, along that curve's direction, to its far end. The points stay, on it."""
    shape = [(np.array([pts[i] for i in r], float).round(), np.array([flags[i] & 1 for i in r], bool)) for r in rings]
    for what, x, y, _ in mask.check(("", "", "", None, shape, None, 0.0)):
        if what != "wave":
            continue
        for ring in rings:
            on = [k for k, i in enumerate(ring) if flags[i] & 1]
            spans = [(on[m], on[(m + 1) % len(on)]) for m in range(len(on))]
            long = [math.dist(pts[ring[a]], pts[ring[b]]) for a, b in spans]
            curved = [(b - a) % len(ring) > 1 for a, b in spans]
            here = [m for m, (a, b) in enumerate(spans) if curved[m] and long[m] < SHORT
                    and min(math.dist(pts[ring[q % len(ring)]], (x, y)) for q in range(a, a + (b - a) % len(ring) + 1)) < SHORT / 2]
            if not here:
                continue
            first = last = here[0]
            for step in (-1, 1):
                m = here[0]
                while curved[(m + step) % len(spans)] and long[(m + step) % len(spans)] < SHORT and abs(m + step - here[0]) < len(spans):
                    m += step
                first, last = (m, last) if step < 0 else (first, m)
            if last - first < 2:
                continue
            nodes = [spans[m % len(spans)][0] for m in range(first, last + 1)] + [spans[last % len(spans)][1]]
            start, end = pts[ring[nodes[0]]], pts[ring[nodes[-1]]]
            back, out = pts[ring[nodes[0] - 1]], pts[ring[(nodes[-1] + 1) % len(ring)]]
            forward = math.dist(back, start) > math.dist(end, out)  # the longer handle says how the curve arrives
            fixed, ahead = (start, back) if forward else (end, out)
            size, reach = math.dist(fixed, ahead), math.dist(start, end) / 2
            bend = tuple(fixed[d] + (fixed[d] - ahead[d]) / size * reach for d in (0, 1))
            at = lambda t: tuple((1 - t) ** 2 * start[d] + 2 * t * (1 - t) * bend[d] + t * t * end[d] for d in (0, 1))
            along = lambda t: tuple((1 - t) * (bend[d] - start[d]) + t * (end[d] - bend[d]) for d in (0, 1))
            total = sum(long[m % len(spans)] for m in range(first, last + 1))
            t = 0.0
            for m, (a, b) in zip(range(first, last + 1), zip(nodes, nodes[1:])):
                until = 1.0 if m == last else t + long[m % len(spans)] / total
                offs = (b - a) % len(ring) - 1
                for q in range(offs):
                    low = t + (until - t) * q / offs
                    step = (until - t) / offs
                    here_at, way = at(low), along(low)
                    pts[ring[(a + 1 + q) % len(ring)]] = tuple(here_at[d] + way[d] * step for d in (0, 1))
                if m != last:
                    pts[ring[b]] = at(until)
                t = until


def flatten_ripples(pts, flags, rings):
    """Draw a curve straight where it winds within RIPPLE units of its chord: the side of the ordinal a's foot."""
    for ring in rings:
        on = [k for k, i in enumerate(ring) if flags[i] & 1]
        for a, b in zip(on, on[1:] + on[:1]):
            offs = [ring[(a + q) % len(ring)] for q in range(1, (b - a) % len(ring))]
            p, r = pts[ring[a]], pts[ring[b]]
            size = math.dist(p, r)
            if len(offs) < 2 or size < mask.LENGTH:
                continue
            path = [p, *(pts[i] for i in offs), r]
            ways = [(v[0] - u[0], v[1] - u[1]) for u, v in zip(path, path[1:])]
            turns = [mask.turn(u, v) for u, v in zip(ways, ways[1:]) if min(math.hypot(*u), math.hypot(*v)) > 1]
            aside = max(abs((pts[i][0] - p[0]) * (r[1] - p[1]) - (pts[i][1] - p[1]) * (r[0] - p[0])) / size for i in offs)
            if aside > RIPPLE or not turns or min(turns) > -mask.WAVE / 2 or max(turns) < mask.WAVE / 2:
                continue
            chord = (r[0] - p[0], r[1] - p[1])
            back, out = pts[ring[a - 1]], pts[ring[(b + 1) % len(ring)]]
            meets = [abs(mask.turn(u, v)) for u, v in (((p[0] - back[0], p[1] - back[1]), chord), (chord, (out[0] - r[0], out[1] - r[1])))]
            if any(mask.KINK < bend < mask.CORNER for bend in meets):
                continue  # straight, it would meet the curve beside it at a slight angle
            for i in offs:
                along = ((pts[i][0] - p[0]) * chord[0] + (pts[i][1] - p[1]) * chord[1]) / size ** 2
                pts[i] = tuple(p[d] + along * chord[d] for d in (0, 1))


def ease(pts, was, flags, rings, held):
    """Line up the handles of every point where the curve turns by a slight angle, or ran more smoothly before the
    moves. At the top or bottom of a curve both handles stay level with the point, and a handle that lies on a line of
    the mask (`held`) stays there: the one across from it is turned instead."""
    def turn(at, a, i, b):
        u, v = (at[i][0] - at[a][0], at[i][1] - at[a][1]), (at[b][0] - at[i][0], at[b][1] - at[i][1])
        return abs(mask.turn(u, v)) if min(math.hypot(*u), math.hypot(*v)) > 1 else 0

    for ring in rings:
        for k, i in enumerate(ring):
            a, b = ring[k - 1], ring[(k + 1) % len(ring)]
            if not flags[i] & 1 or (flags[a] & 1 and flags[b] & 1):
                continue
            now = turn(pts, a, i, b)
            if now < 1 or now > mask.CORNER or now <= min(mask.KINK, turn(was, a, i, b) + 0.5):
                continue
            level = [abs(pts[q][1] - pts[i][1]) < 0.12 * abs(pts[q][0] - pts[i][0]) + SAME for q in (a, b)]
            same_side = (pts[a][1] - pts[i][1]) * (pts[b][1] - pts[i][1]) >= 0  # a top or bottom, not a slope
            if all(level) and same_side and not held & {a, b} and (pts[a][0] - pts[i][0]) * (pts[b][0] - pts[i][0]) < 0:
                for q in (a, b):
                    if not flags[q] & 1:
                        pts[q] = (pts[q][0], pts[i][1])
            elif (a in held) != (b in held):
                stay, go = (a, b) if a in held else (b, a)
                if not flags[go] & 1:
                    far = math.dist(pts[go], pts[i]) / math.dist(pts[stay], pts[i])
                    pts[go] = tuple(pts[i][d] - (pts[stay][d] - pts[i][d]) * far for d in (0, 1))
            elif a not in held:
                pts[a], pts[b] = align(pts[i], pts[a], pts[b], flags[a], flags[b])


def snap(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already on its mask: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font.get("gvar")
    slant = math.tan(math.radians(-font["post"].italicAngle))
    glyfs = {k: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
             for k, w in WEIGHTS.items()} if gvar else {"regular": glyf}
    masks = {k: mask.build_mask(mask.Sheet(font, g, slant)) for k, g in glyfs.items()}
    chars = {}
    for code, gname in sorted(font.getBestCmap().items(), reverse=True):
        chars[gname] = chr(code)
    moved = glyphs = 0
    for gname in font.getGlyphOrder():
        glyph, char = glyf[gname], chars.get(gname)
        if glyph.isComposite() or glyph.numberOfContours <= 0 or (char and len(unicodedata.normalize("NFD", char)) > 1):
            continue
        old = {tuple(v.axes["wght"]): v for v in gvar.variations.get(gname, []) if "wght" in v.axes} if gvar else {}
        if gvar and set(old) != set(AXES.values()):
            continue
        kind = mask.kind_of(gname, mask.base_char(gname, char))
        flags, rings = list(glyph.flags), rings_of(glyph.endPtsOfContours)
        new = {}
        for key, g in glyfs.items():
            was = [tuple(map(float, p)) for p in g[gname].coordinates]
            pts = list(was)
            lines = masks[key][kind] if kind else {"flat": [0.0], "round": [], "bar": []}
            held = set()
            for _ in range(2):  # an edge that meets a line can pull its neighbour a unit off
                true_edges(pts, flags, rings, slant, lines["flat"])
                if kind:
                    held |= meet_lines(pts, flags, rings, lines)
                    if (char or gname[0]) not in mask.CROWDED:
                        even_bars(pts, flags, rings, lines)
                        even_stems(pts, flags, rings, lines, slant)
            close_specks(pts, flags, rings)
            close_spurs(pts, flags, rings)
            for _ in range(3):  # turning one handle can bend the next joint
                ease(pts, was, flags, rings, held)
            redraw_lumps(pts, flags, rings)
            flatten_ripples(pts, flags, rings)
            for _ in range(4):
                if not iron(pts, flags, rings):
                    break
            close_spurs(pts, flags, rings)
            new[key] = [(round(x), round(y)) for x, y in pts]
            settle(new[key], flags, rings, slant, lambda: len(slips(drawn(new[key], flags, rings), slant)))
        count = sum(p != tuple(q) for key, g in glyfs.items() for p, q in zip(new[key], g[gname].coordinates))
        if not count:
            continue
        glyph.coordinates = GlyphCoordinates(new["regular"])
        glyph.recalcBounds(glyf)
        if gvar:
            gvar.variations[gname] = [
                TupleVariation({"wght": axis}, [(x - x0, y - y0) for (x, y), (x0, y0) in zip(new[key], new["regular"])]
                               + list(old[axis].coordinates[-4:])) for key, axis in AXES.items()]
        moved, glyphs = moved + count, glyphs + 1
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {moved} points set on the mask in {glyphs} glyphs")


def main():
    each(snap, font_paths())
