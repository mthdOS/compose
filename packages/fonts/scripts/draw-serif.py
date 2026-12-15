#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Draw Compose Serif on top of the compiled base fonts in sources/base/.

The base fonts' proportions (x-height, widths, stem weight, weight axis) are kept as shipped. Two things change:
horizontal strokes get thinner, and stem ends get serifs. Everything is decided on the Regular master and
applied to Thin, Regular and Black alike, so the result interpolates. Settings are at the top of the file.

Writes fonts/ComposeSerif/variable/*.ttf and fonts/ComposeSerif/webfonts/*.woff2.
"""
import math
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from masters import prepare

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources" / "base"

CONTRAST = 0.78    # how much thinner horizontal strokes get: 0 is like the sans, 1 is hairline
REACH = 56         # how far serifs stick out beside a stem
FOOT_TIP = 0.50    # thickness of a foot's tip, as a share of a horizontal stroke
FOOT_BRACKET = 0.55  # how far up the stem the foot's bracket reaches, as a share of the stem width
FOOT_NOSE = 0.40   # how round the tip's end is
FLAT_TOP = 6       # units: a foot's flat top stays at least this long outside the stroke it leaves
INSIDE = 4         # units: a serif's inner corners stay at least this far inside the stroke they join
FOOT_TIP_MIN = 8   # units: the thinnest a foot's tip gets to keep its flat top; a foot that needs less is dropped
BRACKET_IN = 3     # units: a foot's bracket starts at least this far inside the end of the tip's flat top
BRACKET_MIN = 6    # units: the least a foot's bracket climbs above the tip's top
FLAT_ARM = 1.0    # sideways per unit up: a diagonal flatter than this runs out under its serif on that side
UNDER_TIP = 0.30   # that serif is a thin beak: its tip, as a share of a foot's tip
UNDER_SHARE = 0.40  # how far the beak reaches past the stroke, as a share of its partner's overhang
LEAST = 28         # least room between a serif and the edge of its letter's advance
TIGHT = {"K": 30, "k": 30, "r": 30}  # letters the base sets tight on the right: least room there
FLAG_DROP = 0.45   # how far the flag on a stem's top slopes down, as a share of its length
FLAG_TOP = 0.55    # bends the flag's top edge: 0.5 is straight, higher is more hollow
FLAG_TIP = 0.30    # thickness of the flag's tip, as a share of a horizontal stroke
FLAG_BRACKET = 0.50  # how far the hollow underneath runs down the stem, as a share of the stem width
FLAG_APEX = 10     # how soft the corner at the top of the stem is
SHARE = 0.36       # serifs facing each other inside a letter may use this share of the gap
DIAGONAL_SHARE = 0.20  # the same for the ends of diagonal strokes, which are wide and must stay clearly apart

DIAGONAL = set("AKMNVWXYZkvwxyz")           # letters with diagonals: contrast would change their weight
RISING = set("AKMVWXYkvwxy")                # letters whose rising (/) strokes a pen draws thin; z's diagonal stays heavy
DIAGONAL_CONTRAST = 0.75  # how far a rising stroke is pulled toward the thin master: about the horizontals' contrast,
                          # as text serifs have it (their thin diagonals measure their bar weight plus a little)
NO_FOOT = {"a": -1, "d": -1, "u": -1, "b": 1, "r": 1}  # sides where a foot would hit the bowl
LETTERS = [*"ABCDEFGHIJKLMNOPQRSTUVWXYZ", *"abcdefghijklmnopqrstuvwxyz", "ı", "ȷ", *"14"]
LIGATURES = ["f_f", "f_i", "f_l", "f_f_i", "f_f_l"]  # drawn as single outlines in the base: they need serifs too
FIGURES = "14"     # figures that stand on a stem: they get a foot, as a capital's stem does, and nothing else
MASTERS = {"thin": 100, "regular": 400, "black": 950}


def glyph_name(cmap, char):
    """A character's glyph, or the glyph itself when it is named (a ligature has no character of its own)."""
    return cmap[ord(char)] if len(char) == 1 else char


def contours(glyph):
    out, start = [], 0
    for end in glyph.endPtsOfContours:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def area(points):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2


def measure(coords, flags, ends_of, names):
    """Stem width and horizontal-bar thickness, from the I and H of one master."""
    low = min(p[1] for p in names["I"])
    xs = [p[0] for p in names["I"] if abs(p[1] - low) < 2]  # the foot, so a slanted I isn't too wide
    ys = sorted({round(p[1]) for p in names["H"]})
    return max(xs) - min(xs), ys[-2] - ys[1]


class Master:
    """One static instance of the font (a loaded TTFont), plus the letters' coordinates in it."""

    def __init__(self, source, wght):
        self.font = instantiateVariableFont(source, {"wght": wght}, inplace=False)
        self.glyf, self.cmap = self.font["glyf"], self.font.getBestCmap()
        self.coords, self.flags, self.advance = {}, {}, {}
        for char in LETTERS + LIGATURES:
            name = glyph_name(self.cmap, char)
            glyph = self.glyf[name]
            if glyph.isComposite():
                continue
            self.coords[name] = [(float(x), float(y)) for x, y in glyph.coordinates]
            self.flags[name] = list(glyph.flags)
            self.advance[name] = self.font["hmtx"][name][0]

    def points(self, char):
        return self.coords[self.cmap[ord(char)]]


def find(master, name, levels):
    """Stem ends on the regular master: (contour, index of left-to-right edge start, kind)."""
    glyph, coords = master.glyf[name], master.coords[name]
    stem, bar = master.stem, master.bar
    found = []
    for k, idx in enumerate(contours(glyph)):
        flags = master.flags[name]
        pts = [(*coords[i], flags[i] & 1) for i in idx]
        if area([(x, y) for x, y, _ in pts]) > 0:  # a counter: leave it alone
            continue
        n = len(pts)
        for i in range(n):
            b, c = pts[i], pts[(i + 1) % n]
            if not (b[2] and c[2]) or abs(b[1] - c[1]) > 2:
                continue
            width = abs(c[0] - b[0])
            wide = width > 1.4 * stem  # a bar that runs on from the stem (B D E F P R): only its outer-left end can have a serif
            if width < 0.7 * stem:
                continue
            bottom = c[0] < b[0]  # a clockwise outline runs leftwards along its bottom edges
            level = min(levels, key=lambda v: abs(v - b[1]))
            if abs(level - b[1]) > 4 or (level in master.low) != bottom:
                continue
            left, right = (c, b) if bottom else (b, c)
            into = 1 if bottom else -1  # from the edge into the stem
            # Each corner gets a serif when its outer side is a long, near-vertical stem edge. The edge may pass
            # through several points, and gentle curves, before it ends (d, u, q, a).
            for side, corner, first in ((-1, left, i + 2 if bottom else i - 1),
                                        (1, right, i - 1 if bottom else i + 2)):
                if wide and side > 0:
                    continue
                step = 1 if first > i else -1
                run = 0
                for j in range(first, first + step * n, step):
                    x, y, _ = pts[j % n]
                    rise = (y - corner[1]) * into
                    if rise < 0 or abs(x - corner[0] - master.slant * (y - corner[1])) > 10:
                        break
                    run = rise
                if run > bar * 1.2:
                    found.append((k, i, "foot" if bottom else "head", side))
    return found


def find_diagonal(master, name, levels):
    """Flat cuts at the ends of diagonal strokes (the feet of x and A, the tops of v w x y V W X Y).

    A stroke end counts when its cut is flat at a baseline, x-height or cap height and both edges leaving it run in
    the same diagonal direction. An apex, where the two edges lean apart, is left plain. Each result is
    (contour, index of the cut's first point, kind, side, index of the far end of the edge on that side, the edge's
    slope dx/dy on the Regular master, which every weight uses so a heavy master's crowded outline cannot skew it)."""
    glyph, coords = master.glyf[name], master.coords[name]
    stem = master.stem
    found = []
    for k, idx in enumerate(contours(glyph)):
        flags = master.flags[name]
        pts = [(*coords[i], flags[i] & 1) for i in idx]
        if area([(x, y) for x, y, _ in pts]) > 0:
            continue
        n = len(pts)
        for i in range(n):
            b, c = pts[i], pts[(i + 1) % n]
            if not (b[2] and c[2]) or abs(b[1] - c[1]) > 2:
                continue
            if not 0.9 * stem <= abs(c[0] - b[0]) <= 3.2 * stem:
                continue
            bottom = c[0] < b[0]
            level = min(levels, key=lambda v: abs(v - b[1]))
            if abs(level - b[1]) > 4 or (level in master.low) != bottom:
                continue
            up = 1 if bottom else -1
            left, right = (c, b) if bottom else (b, c)
            far_left, far_right = ((i + 2) % n, (i - 1) % n) if bottom else ((i - 1) % n, (i + 2) % n)

            def lean(corner, far):
                dy = (pts[far][1] - corner[1]) * up
                if dy < stem * 0.6 or not pts[far][2]:
                    return None
                return (pts[far][0] - corner[0]) / (pts[far][1] - corner[1])

            m_left, m_right = lean(left, far_left), lean(right, far_right)
            if m_left is None or m_right is None or m_left * m_right <= 0:
                continue
            if min(abs(m_left), abs(m_right)) < 0.2 or max(abs(m_left), abs(m_right)) > 2.5 or abs(m_left - m_right) > 0.4:
                continue
            kind = "foot" if bottom else "head"
            found += [(k, i, kind, -1, far_left, m_left), (k, i, kind, 1, far_right, m_right)]
    return found


def flat_edges(master, name):
    """Indices of the points that end a horizontal edge: the cuts and bars whose thickness contrast changes."""
    coords, flags, found = master.coords[name], master.flags[name], set()
    for idx in contours(master.glyf[name]):
        for a, b in zip(idx, idx[1:] + idx[:1]):
            if flags[a] & 1 and flags[b] & 1 and abs(coords[a][1] - coords[b][1]) <= 2 \
                    and abs(coords[a][0] - coords[b][0]) > master.stem * 0.3:
                found |= {a, b}
    return found


def smooth_points(coords, flags, glyph):
    """On-curve points where the outline passes through without a corner: (point, previous, next), at least one of
    them a curve's control point, the turn no larger than integer coordinates explain."""
    found = []
    for idx in contours(glyph):
        n = len(idx)
        for k, i in enumerate(idx):
            a, b = idx[k - 1], idx[(k + 1) % n]
            if not flags[i] & 1 or (flags[a] & 1 and flags[b] & 1):
                continue
            (px, py), (ax, ay), (bx, by) = coords[i], coords[a], coords[b]
            u, v = (px - ax, py - ay), (bx - px, by - py)
            lu, lv = math.hypot(*u), math.hypot(*v)
            if lu < 1 or lv < 1:
                continue
            turn = abs(math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])))
            if turn <= math.degrees(math.atan(0.71 / lu) + math.atan(0.71 / lv)) + 0.5:
                found.append((i, a, b))
    return found


def keep_smooth(coords, flags, smooth):
    """Put back the tangents a vertical pull has bent: at each formerly smooth point both neighbours line up again,
    along the straight side when there is one, otherwise along the mean of the two directions; handles keep their
    lengths."""
    out = list(coords)
    for i, a, b in smooth:
        (px, py), (ax, ay), (bx, by) = out[i], out[a], out[b]
        u, v = (px - ax, py - ay), (bx - px, by - py)
        lu, lv = math.hypot(*u), math.hypot(*v)
        if lu < 1 or lv < 1:
            continue
        if flags[a] & 1:
            d = (u[0] / lu, u[1] / lu)
        elif flags[b] & 1:
            d = (v[0] / lv, v[1] / lv)
        else:
            d = (u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv)
            ld = math.hypot(*d)
            d = (d[0] / ld, d[1] / ld)
        if not flags[a] & 1:
            out[a] = (px - d[0] * lu, py - d[1] * lu)
        if not flags[b] & 1:
            out[b] = (px + d[0] * lv, py + d[1] * lv)
    return out


def add_contrast(masters, name, only=None):
    """Thin the horizontal strokes by pulling each master toward the thin one. `only` limits it to those points: a
    diagonal letter's slanted edges keep their weight, but its cuts and bars still land at the same heights as everyone's.
    The pull is vertical and differs from point to point, so a curve that ran smoothly through a point is lined up
    again afterwards."""
    thin = masters["thin"].coords[name]
    for m in masters.values():
        if m is masters["thin"]:
            continue
        smooth = smooth_points(m.coords[name], m.flags[name], m.glyf[name])
        m.coords[name] = [(x, y + (ty - y) * CONTRAST) if only is None or i in only else (x, y)
                          for i, ((x, y), (_, ty)) in enumerate(zip(m.coords[name], thin))]
        m.coords[name] = keep_smooth(m.coords[name], m.flags[name], smooth)
    masters["thin"].coords[name] = [(x, y) for x, y in thin]


def rising_strokes(master, name):
    """The rising (/) strokes of a letter on this master: pairs of point chains (left edge, right edge), each a list of
    (point index, neighbour index) for the straight edges along one side of the stroke. A rising stroke leans further
    right than the font's stems do; the ink of a clockwise outline lies to the right of the way it runs."""
    coords, flags = master.coords[name], master.flags[name]
    edges = []
    for idx in contours(master.glyf[name]):
        for a, b in zip(idx, idx[1:] + idx[:1]):
            (xa, ya), (xb, yb) = coords[a], coords[b]
            if not (flags[a] & 1 and flags[b] & 1) or abs(yb - ya) < master.stem * 0.6:
                continue
            s = (xb - xa) / (yb - ya)
            if 0.2 <= s - master.slant <= 2.5:
                edges.append((s, xa - s * ya, 1 if yb > ya else -1, a, b, min(ya, yb), max(ya, yb)))
    lines = []  # collinear edges (the two halves of x's stroke either side of the crossing) make one line
    for s, x0, ink, a, b, lo, hi in edges:
        for line in lines:
            if line["ink"] == ink and abs(line["s"] - s) < 0.06 and abs(line["x0"] - x0) < 6:
                line["pts"] += [a, b]
                line["lo"], line["hi"] = min(line["lo"], lo), max(line["hi"], hi)
                break
        else:
            lines.append({"s": s, "x0": x0, "ink": ink, "pts": [a, b], "lo": lo, "hi": hi})
    strokes = []
    for left in (l for l in lines if l["ink"] > 0):  # ink to the right: the stroke's left edge
        best = None
        for right in (l for l in lines if l["ink"] < 0):
            if abs(right["s"] - left["s"]) > 0.1 or min(left["hi"], right["hi"]) - max(left["lo"], right["lo"]) < master.stem:
                continue
            width = (right["x0"] - left["x0"]) / math.hypot(1, left["s"])  # across the stroke
            if 0.4 * master.stem <= width <= 1.6 * master.stem and (best is None or width < best[0]):
                best = (width, right)
        if best:
            strokes.append((left, best[1]))
    return strokes


def thin_rising(masters, name):
    """Give the rising strokes the pen's contrast, as the horizontals have it: each master's stroke is pulled toward
    the thin master's by DIAGONAL_CONTRAST, both edges moving in so the stroke keeps its middle. A point where the
    edge meets another stroke or a cut slides along that other edge, so the other stroke keeps its own line, and an
    off-curve point beside it moves with it, so the curve leaves in the same direction."""
    regular = masters["regular"]
    found = rising_strokes(regular, name)
    if not found:
        return 0
    def across(m, line):
        pts = [m.coords[name][i] for i in line["pts"]]
        (xa, ya), (xb, yb) = pts[0], pts[1]
        s = (xb - xa) / (yb - ya)
        return s, xa - s * ya
    for key, m in masters.items():
        if key == "thin":
            continue
        thin = masters["thin"]
        coords, flags = list(m.coords[name]), m.flags[name]
        moved = {}
        for left, right in found:
            (s, l0), (_, r0) = across(m, left), across(m, right)
            (ts, tl0), (_, tr0) = across(thin, left), across(thin, right)
            width, thin_width = (r0 - l0) / math.hypot(1, s), (tr0 - tl0) / math.hypot(1, ts)
            want = width + (thin_width - width) * DIAGONAL_CONTRAST
            if want >= width:
                continue
            shift = (width - want) * math.hypot(1, s) / 2  # horizontal move of each edge
            for line, dx in ((left, shift), (right, -shift)):
                members = set(line["pts"])
                for i in members:
                    contour = next(c for c in contours(m.glyf[name]) if i in c)
                    k, n = contour.index(i), len(contour)
                    prev, nxt = contour[k - 1], contour[(k + 1) % n]
                    others = [j for j in (prev, nxt) if j not in members]
                    x, y = coords[i]
                    vector = (dx, 0.0)
                    if len(others) == 1:
                        j = others[0]
                        ox, oy = coords[j][0] - x, coords[j][1] - y
                        denom = ox - s * oy
                        if math.hypot(ox, oy) > 1 and abs(denom) > 0.3 * math.hypot(ox, oy):
                            t = dx / denom
                            if math.hypot(t * ox, t * oy) <= 4 * abs(dx):
                                vector = (t * ox, t * oy)
                        if not flags[j] & 1:
                            moved[j] = vector
                    moved[i] = vector
        for i, (vx, vy) in moved.items():
            coords[i] = (coords[i][0] + vx, coords[i][1] + vy)
        m.coords[name] = coords
    return len(found)


def edge_at(pts, y, near):
    """Where the letter's own outline crosses height y closest to x=near: (x, dx/dy there), or None.
    pts are (x, y, on) of one contour; off-curve points imply on-curve midpoints."""
    hits = [h for h in crossings_at(pts, y) if abs(h[0] - near) < 25]
    return min(hits, key=lambda h: abs(h[0] - near)) if hits else None


def stroke_at(pts, y, x):
    """The stretch (left, right) of height y that the contour fills around x, or None if x is outside it."""
    xs = sorted(h[0] for h in crossings_at(pts, y))
    for left, right in zip(xs[::2], xs[1::2]):
        if left <= x <= right:
            return left, right
    return None


def crossings_at(pts, y):
    """Every place the contour crosses height y: [(x, dx/dy there)]."""
    full = []
    for i, q in enumerate(pts):
        full.append(q)
        r = pts[(i + 1) % len(pts)]
        if not q[2] and not r[2]:
            full.append(((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, 1))
    start = next((i for i, q in enumerate(full) if q[2]), None)
    if start is None:
        return None
    ring = full[start:] + full[:start + 1]
    segs, i = [], 0
    while i < len(ring) - 1:
        if ring[i + 1][2]:
            segs.append((ring[i][:2], None, ring[i + 1][:2]))
            i += 1
        else:
            segs.append((ring[i][:2], ring[i + 1][:2], ring[i + 2][:2]))
            i += 2
    hits = []
    for a, c, b in segs:
        if c is None:
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)  # a line as a degenerate quadratic
        qa, qb, qc = a[1] - 2 * c[1] + b[1], 2 * (c[1] - a[1]), a[1] - y
        if abs(qa) < 1e-9:
            ts = [-qc / qb] if abs(qb) > 1e-9 else []
        else:
            disc = qb * qb - 4 * qa * qc
            ts = [] if disc < 0 else [(-qb + sgn * math.sqrt(disc)) / (2 * qa) for sgn in (1, -1)]
        for t in ts:
            if not 0 <= t <= 1:
                continue
            dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1])
            if abs(dy) < 1e-6:
                continue
            x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0]
            dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0])
            hits.append((x, dx / dy))
    return hits


def foot(x, y, up, side, reach, inner, bar, stem, slant, edge=None, run=None, overhang=None, beak=False):
    """A stem's foot (or a capital's head), in the same hand as the flag: a thin rounded tip on a flat edge, and one
    hollow bracket sweeping from the tip up into the stem. `up` is 1 for a foot and -1 for a head. `overhang`, if
    given, is how far the tip's flat top reaches past the stroke, in place of `reach` from the corner. `beak` is for
    the side a stroke flatter than 45° runs out under (Serif Italic K's and k's arms): the stroke's edge meets the
    tip's underside at an acute angle, so a full tip hangs down as a knob and the bracket turns back on itself. There
    the tip is thin and the bracket runs as far along the edge as the tip reaches past it, a fillet that cannot curl."""
    tip = bar * FOOT_TIP + 4
    if beak:
        tip = max(FOOT_TIP_MIN, tip * UNDER_TIP)
    lean = slant * up                                    # a slanted stem moves sideways as it goes up
    far = (x + side * reach, y)

    def bracket(height):
        """Where the bracket leaves the tip's top (cove) and joins the stem (root), and how far the stem's real
        edge sits from the straight line the stem leans along."""
        cove = (x + lean * tip, y + up * tip)           # where the tip's top would meet the stem's edge line
        root = (x + lean * height, y + up * height)
        hit = edge(root[1], root[0]) if edge else None
        if not hit:
            return cove, root, 0
        # join the letter's real edge, going the way it goes, so line and curve meet without a step
        return (hit[0] + hit[1] * (cove[1] - root[1]), cove[1]), (hit[0], root[1]), hit[0] - root[0]

    while True:
        height = tip + stem * FOOT_BRACKET              # how far up the stem the bracket reaches
        if run:  # an edge that is short (it ends at a crotch or a bend) must not be followed past its straight run
            height = min(height, max(tip * 1.5, run * 0.4))
        cove, root, shift = bracket(height)
        # a stroke that leans out over its own serif reaches past the tip at the tip's height when the tip is thick
        # (Serif Italic X and k at Black): the serif would fold back inside the stroke and kink the weights between.
        # Its tip thins until its flat top keeps FLAT_TOP outside the stroke.
        if (far[0] - cove[0]) * side >= FLAT_TOP or tip <= FOOT_TIP_MIN:
            break
        tip = max(FOOT_TIP_MIN, tip * 0.9)
    if overhang:
        far = (cove[0] + side * max(overhang, FLAT_TOP), y)
    if (far[0] - cove[0]) * side < FLAT_TOP:  # thin as it gets and still short: it reaches further out instead
        far = (cove[0] + side * FLAT_TOP, y)  # (Serif Italic y's tail serif at Black kept 4 units and hooked)
    # The bracket is one curve from the stem down to the tip's top, so it must end further out than it starts. A
    # stroke that leans out over its serif can start further out than the tip reaches (Serif Italic y's tail and v's
    # right arm, at Black): the curve runs past its end and turns back. It climbs the stem only as far as stays
    # inside the tip's end.
    while (far[0] - root[0]) * side < BRACKET_IN and height > tip + BRACKET_MIN:
        height = max(tip + BRACKET_MIN, height - 2)
        cove, root, shift = bracket(height)
    if beak:
        reach_out = max(overhang or (far[0] - cove[0]) * side, FLAT_TOP)
        height = tip + reach_out / math.hypot(1, lean)
        cove, root, shift = bracket(height)
        far = (cove[0] + side * reach_out, y)
    elif overhang:  # a shorter bracket follows the edge to a different cove
        far = (cove[0] + side * max(overhang, FLAT_TOP), y)
    elif (far[0] - cove[0]) * side < FLAT_TOP:
        far = (cove[0] + side * FLAT_TOP, y)
    top = (far[0], y + up * tip)
    bulge = far[0] + side * tip * FOOT_NOSE * 0.6       # the round end leaves both flat edges along them
    return [(inner, y, 1), (*far, 1), (bulge, y, 0), (bulge, top[1], 0), (*top, 1), (*cove, 0), (*root, 1),
            (inner + lean * height + shift, root[1], 1)]


def flag(x, y, side, reach, inner, bar, stem, slant, edge=None):
    """A stem's head serif, drawn like a pen entering the stem: a thin tip, a top edge sloping up to a softened
    apex, and a hollow bracket underneath that runs into the stem."""
    drop = reach * FLAG_DROP
    tip = bar * FLAG_TIP + 4
    depth = drop + tip + stem * FLAG_BRACKET            # how far down the stem the bracket reaches
    far = (x + side * reach, y - drop)                   # top of the tip
    base = (far[0], far[1] - tip)                        # bottom of the tip
    root = (x - slant * depth, y - depth)               # on the stem's edge
    cove = (x - slant * (drop + tip), base[1])          # where the tip's underside meets the stem's edge line
    pull = (x + side * reach * 0.5, y - drop * FLAG_TOP)  # bends the top edge: below the chord is slightly hollow
    ux, uy = pull[0] - x, pull[1] - y
    length = math.hypot(ux, uy)
    apex = FLAG_APEX
    hit = edge(root[1], root[0]) if edge else None
    shift = 0
    if hit:  # join the letter's real edge, going the way it goes, so line and curve meet without a step
        shift = hit[0] - root[0]
        root = (hit[0], root[1])
        cove = (hit[0] + hit[1] * (cove[1] - root[1]), cove[1])
    # The tip's round end leaves the top edge in the direction it arrives and meets the underside level, so the
    # outline turns without a corner: two off-curve points, one on each tangent, with the curve's midpoint between.
    fx, fy = far[0] - pull[0], far[1] - pull[1]
    reach_on = tip * 0.5 / math.hypot(fx, fy)
    nose = (far[0] + fx * reach_on, far[1] + fy * reach_on)
    return [(inner, y, 1), (x - side * apex, y, 1), (x, y, 0),
            (x + ux / length * apex, y + uy / length * apex, 1), (*pull, 0), (*far, 1),
            (*nose, 0), (nose[0], base[1], 0), (*base, 1),
            (*cove, 0), (*root, 1), (inner + shift, root[1], 1)]


def crosses(shape):
    """True when the straight-line chain through the shape's points crosses itself."""
    pts = [(x, y) for x, y, _ in shape]
    n = len(pts)

    def side(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        for j in range(i + 2, n):
            if (j + 1) % n == i:
                continue
            c, d = pts[j], pts[(j + 1) % n]
            if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                return True
    return False


def grow(master, name, serifs, caps, bad=None, overhangs=None, measured=None):
    """New contours for one master. `overhangs` maps a serif's index to how far its tip reaches past the stroke;
    `measured`, if given, is filled with each serif's overhang as drawn (None for a flag)."""
    coords, flags = master.coords[name], master.flags[name]
    glyph = master.glyf[name]
    idx = contours(glyph)
    drawn = []
    for k, i, kind, side, *far in serifs:
        n = len(idx[k])
        b, c = coords[idx[k][i]], coords[idx[k][(i + 1) % n]]
        corner = (b if kind == "head" else c) if side < 0 else (c if kind == "head" else b)
        x, y = corner
        gap = [abs(px - x) for j, (px, py) in enumerate(coords) if flags[j] & 1 and abs(py - y) < 3
               and (px - x) * side > 1]
        reach = min([REACH] + [g * (DIAGONAL_SHARE if far else SHARE) for g in gap])
        inner = x - side * min(abs(c[0] - b[0]) - 3, master.stem * 0.6)
        slant = master.slant
        outline = [(*coords[j], flags[j] & 1) for j in idx[k]]
        edge = lambda at, near, outline=outline: edge_at(outline, at, near)
        if far:  # a diagonal stroke's end: the serif joins along the stroke's own edge, as it leans in this master
            # (thin_rising leaves Thin and Black leaning differently from Regular: going by Regular's lean, Serif
            # Italic A's inner foot looked for the edge 25+ units off at Black and stood out from the leg as a shelf)
            here = edge(y + (1 if kind == "foot" else -1) * 2, x)
            slant = here[1] if here else far[1]
        run = abs(coords[idx[k][far[0]]][1] - y) if far else None
        over = (overhangs or {}).get(len(drawn))
        into = 1 if kind == "foot" else -1  # from the cut into the stroke
        beak = runs_under(far, into, side)
        if kind == "foot":
            shape = foot(x, y, 1, side, reach, inner, master.bar, master.stem, slant, edge, run, over, beak)
        elif caps or far:
            shape = foot(x, y, -1, side, reach, inner, master.bar, master.stem, slant, edge, run, over, beak)
        else:
            shape = flag(x, y, side, reach, inner, master.bar, master.stem, master.slant, edge)
        if measured is not None:
            measured.append((shape[1][0] - shape[5][0]) * side if kind == "foot" or caps or far else None)
        for j, start in ((0, x), (len(shape) - 1, shape[-2][0])):
            # the serif's two inner corners sit inside the stroke, clear of its far edge: a diagonal's far edge
            # can lean differently from the edge the serif follows (Serif Italic A's left leg at Black put its
            # inner corner out into the counter)
            px, py = shape[j][:2]
            fill = stroke_at(outline, py + (into if j == 0 else 0), start - side)
            if fill is None:
                continue
            limit = (fill[1] if side < 0 else fill[0]) + side * INSIDE
            if (px - limit) * -side > 0 and (limit - start) * -side > INSIDE:
                shape[j] = (limit, py, 1)
        flat = abs(b[1] - c[1]) <= 2  # the cut must still be flat at this weight, or the master's outline differs
        # no room for a bracket before the edge ends (1.7 tips keeps Serif Italic k's outer arm serif at Black)
        short = far and run < 1.7 * (master.bar * FOOT_TIP + 4)
        folded = (shape[1][0] - shape[5][0]) * side < FLAT_TOP / 2  # the tip could not keep a flat top
        if far and bad is not None and (crosses(shape) or not flat or short or folded
                                        or not 0.2 <= abs(slant) <= 2.5):
            bad.add(len(drawn))  # a diagonal serif that does not hold together at this weight is dropped everywhere
        if area(shape) > 0:
            shape.reverse()
        drawn.append(shape)
    return drawn


def runs_under(far, into, side):
    """True for a diagonal serif that its stroke runs out under at flatter than 45°: it is drawn as a beak."""
    return bool(far) and far[1] * into * side > 0 and abs(far[1]) > FLAT_ARM


def grow_inner(masters, name, serifs, caps):
    """{master: {serif index: overhang}} for the inner serif at each diagonal stroke's end: the one the stroke leans
    out under, so its tip reaches less far past the stroke than its partner's on the other side. Measured from the
    corner, it shrank as the tip thickened (Serif v's inner serifs reached 47 units past the arm at Thin, 40 at
    Regular and 15 at Black, beside outer serifs of 65, 73 and 91), and read as a spur beside the outer one at
    Black. It keeps at least the share of its partner's overhang that it has at Regular, so it grows with the weight
    as its partner does. It is never made shorter: at Thin it already reaches further than that share (47 units for
    v), and cutting it back left Serif K's, k's and Serif Italic X's inner serifs too short to bracket cleanly. A beak
    keeps UNDER_SHARE of its partner's overhang at every master: its share at Regular is only what the thick tip
    left over (8 units of 104 on Serif Italic K's arm)."""
    measured = {}
    for key, m in masters.items():
        measured[key] = []
        grow(m, name, serifs, caps, measured=measured[key])
    regular, targets = measured["regular"], {key: {} for key in masters}
    for a, (k, i, kind, side, *far) in enumerate(serifs):
        partner = next((b for b, s in enumerate(serifs)
                        if s[:3] == (k, i, kind) and s[3] == -side and len(s) > 4), None)
        if not far or partner is None or not regular[a] or not regular[partner] or regular[a] >= regular[partner]:
            continue
        beak = runs_under(far, 1 if kind == "foot" else -1, side)
        for key in masters:
            share = measured[key][partner] * (UNDER_SHARE if beak else regular[a] / regular[partner])
            if share > measured[key][a]:
                targets[key][a] = share
    return targets


def room(master, name, shapes, char):
    """(shift, wider): how far to move the outline right and how much to widen the advance so every serif keeps
    LEAST of room. Italics are measured with the slant taken out: a slanted stem's top corner sits far right of its
    foot, so its bounding box says nothing about the room next to the neighbouring letter, whose outline slants
    the same way. There the room a side lacks is first taken from the other side's spare room, by moving the
    outline, and the advance grows only by what is still missing."""
    lean = master.slant
    flat = lambda x, y: x - lean * y
    xs = [flat(x, y) for x, y in master.coords[name]]
    old = list(xs)
    for shape in shapes:
        for j, (px, py, on) in enumerate(shape):
            if on:
                xs.append(flat(px, py))
            else:  # a curve's widest point is a quarter of the way past its control point
                before, after = shape[j - 1], shape[(j + 1) % len(shape)]
                xs.append((flat(before[0], before[1]) + 2 * flat(px, py) + flat(after[0], after[1])) / 4)
    new_l, new_r = min(xs), max(xs)
    advance = master.advance[name]
    left = max(0, LEAST - new_l) if new_l < min(old) - 1 else 0
    right = max(0, LEAST - (advance - new_r)) if new_r > max(old) + 1 else 0
    if char in TIGHT:
        right = max(right, TIGHT[char] - (advance - new_r))
    if not lean:
        return left, left + right
    free_l, free_r = max(0, new_l - LEAST), max(0, advance - new_r - LEAST)
    if left and not right:
        return left, max(0, left - free_r)
    if right and not left:
        moved = min(right, free_l)
        return -moved, right - moved
    return left, left + right


def build(source, out_stem, italic):
    font = TTFont(source)
    prepare(font)  # the base's masters number some glyphs' points differently, which would fold them at mid weights
    masters = {key: Master(font, w) for key, w in MASTERS.items()}
    regular = masters["regular"]
    for m in masters.values():
        m.slant = math.tan(math.radians(-font["post"].italicAngle))
        m.stem, m.bar = measure(None, None, None, {"I": m.points("I"), "H": m.points("H")})
        m.low = {min(p[1] for p in m.points("p"))}
    levels = [0, *(max(p[1] for p in regular.points(c)) for c in "xHd"), *regular.low]
    regular.low |= {0}
    for m in masters.values():
        m.low = regular.low
    glyf, gvar, hmtx = font["glyf"], font["gvar"], font["hmtx"]
    changed, detail = {}, {}
    flat_names = {regular.cmap[ord(c)] for c in DIAGONAL}
    for char in LETTERS + LIGATURES:
        name = glyph_name(regular.cmap, char)
        if name not in regular.coords:
            continue
        serifs = find(regular, name, levels)
        if char in DIAGONAL:
            have = {(k, i, side) for k, i, _, side, *_ in serifs}  # a slanted stem is not also a diagonal stroke
            serifs += [d for d in find_diagonal(regular, name, levels) if (d[0], d[1], d[3]) not in have]
        add_contrast(masters, name, flat_edges(regular, name) if name in flat_names else None)
        if char in RISING:
            thin_rising(masters, name)
        caps = char.isupper()
        sides = NO_FOOT.get(char)
        serifs = [s for s in serifs if not (s[2] == "foot" and s[3] == sides)]
        if char in FIGURES:
            serifs = [s for s in serifs if s[2] == "foot"]
        elif not caps:
            serifs = [s for s in serifs if s[2] == "foot" or s[3] == -1 or len(s) > 4]
        broken = set()
        inner = grow_inner(masters, name, serifs, caps)
        for key, m in masters.items():
            grow(m, name, serifs, caps, broken, inner[key])
        if broken:
            serifs = [x for n, x in enumerate(serifs) if n not in broken]
            build.dropped = getattr(build, "dropped", 0) + len(broken)
            inner = grow_inner(masters, name, serifs, caps)
        shapes = {key: grow(m, name, serifs, caps, overhangs=inner[key]) for key, m in masters.items()}
        moves = {key: room(m, name, shapes[key], char) for key, m in masters.items()}
        changed[name] = (shapes, moves, len(serifs))
        detail[name] = " ".join(f"{kind[0]}{'-' if side < 0 else '+'}" for _, _, kind, side, *_ in serifs)
        for key, m in masters.items():
            left, wider = moves[key]
            old = [(x + left, y) for x, y in m.coords[name]]
            flat = [p for shape in shapes[key] for p in shape]  # (x, y, on)
            m.new = getattr(m, "new", {})
            m.new[name] = (old + [(x + left, y) for x, y, _ in flat], wider)
    # Write the default (Regular) glyphs, then the two sets of deltas against it.
    for name, (shapes, moves, count) in changed.items():
        base = masters["regular"].new[name][0]
        glyph = glyf[name]
        flags = list(glyph.flags)
        ends = list(glyph.endPtsOfContours)
        for shape in shapes["regular"]:
            flags += [on for _, _, on in shape]
            ends.append(ends[-1] + len(shape))
        flags[0] |= 0x40  # overlapping contours
        new = Glyph()
        new.numberOfContours = len(ends)
        new.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in base])
        new.flags = bytearray(flags)
        new.endPtsOfContours = ends
        new.program = ttProgram.Program()
        new.program.fromBytecode(b"")
        new.recalcBounds(glyf)
        glyf[name] = new
        adv0 = round(masters["regular"].advance[name] + masters["regular"].new[name][1])
        hmtx[name] = (adv0, round(new.xMin))
        variations = []
        for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
            pts = masters[key].new[name][0]
            adv = round(masters[key].advance[name] + masters[key].new[name][1])
            deltas = [(round(x) - round(x0), round(y) - round(y0)) for (x, y), (x0, y0) in zip(pts, base)]
            deltas += [None, (adv - adv0, 0), None, None]
            variations.append(TupleVariation({"wght": axis}, deltas))
        gvar.variations[name] = variations
    build.detail = detail
    return font, changed


def main():
    # Reuse the naming and release helpers from import-base.py without running its imports.
    ns = {"__name__": "import_base_helpers", "__file__": str(Path(__file__).with_name("import-base.py"))}
    code = Path(__file__).with_name("import-base.py").read_text().split("\nrelease(")[0]
    exec(compile(code, "import-base.py", "exec"), ns)
    for src, italic in (("base-variable.ttf", False), ("base-variable-italic.ttf", True)):
        font, changed = build(SRC / src, "ComposeSerif", italic)
        if "HVAR" in font:
            del font["HVAR"]  # advances now live in gvar's phantom points
        ns["rename"](font, "Compose Serif", italic)
        ps = "ComposeSerif"
        folder = ROOT / "fonts" / ps
        ttf = folder / "variable" / f"{ps}{'-Italic' if italic else ''}[opsz,wght].ttf"
        woff2 = folder / "webfonts" / f"{ps}-Variable{'Italic' if italic else ''}.woff2"
        for path, flavor in ((ttf, None), (woff2, "woff2")):
            path.parent.mkdir(parents=True, exist_ok=True)
            font.flavor = flavor
            font.save(path)
            print(path.relative_to(ROOT))
        print(f"{sum(1 for v in changed.values() if v[2])} letters with serifs, {len(changed)} with changes"
              f", {getattr(build, 'dropped', 0)} diagonal serifs dropped")
        build.dropped = 0
        print("  serifs on:", "; ".join(f"{k}: {build.detail[k]}" for k, v in sorted(changed.items()) if v[2]))


main()
