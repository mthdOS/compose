"""Draw Compose Serif on top of the compiled base fonts in sources/base/.

The base fonts' proportions (x-height, widths, stem weight, weight axis) are kept as shipped. Two things change:
horizontal strokes get thinner, and stroke ends get serifs. Everything is decided on the Regular master and
applied to Thin, Regular and Black alike, so the result interpolates. Settings are at the top of the file.

How a stroke ends depends on what it is, in every letter, figure and symbol:
  * An upright stem stands on a slab foot and enters with a flag. A diagonal's end has a slab that reaches about as far
    past the stroke on either side.
  * A horizontal bar ends in a beak (E F L T Z z 2 3 7).
  * The italic's small letters are written rather than built: a flag where the pen enters, a bare foot under every stem
    but the last, and an exit stroke under the last (a d h i k l m n t u x). Only p and q keep a slab, under the line.

Writes fonts/ComposeSerif/variable/*.ttf and fonts/ComposeSerif/webfonts/*.woff2.
"""
import copy
import math

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.strokes import BEAK_DROP, BEAK_LEAST, beak, exit_stroke, lerp, line_x, meet, pieces, quad, tail, trace
from tools.lib.fonts import FILES, ROOT, SOURCES, save
from tools.lib.masters import prepare
from tools.steps.base import rename

SRC = SOURCES / "base"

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
LEAN = 0.15        # sideways per unit up: a stroke that leans less is upright, and gets a stem's serifs
FLAT_ARM = 1.0     # sideways per unit up: a stroke that leans more covers the serif on the side it leans over, so has none
LEAST = 28         # least room between a serif and the edge of its letter's advance
TIGHT = {"K": 30, "k": 30, "r": 30}  # letters the base sets tight on the right: least room there
FLAG_DROP = 0.45   # how far the flag on a stem's top slopes down, as a share of its length
FLAG_TOP = 0.55    # bends the flag's top edge: 0.5 is straight, higher is more hollow
FLAG_TIP = 0.30    # thickness of the flag's tip, as a share of a horizontal stroke
FLAG_BRACKET = 0.50  # how far the hollow underneath runs down the stem, as a share of the stem width
FLAG_APEX = 10     # how soft the corner at the top of the stem is
SHARE = 0.31       # serifs facing each other inside a letter may use this share of the gap
CORNER_COVER = 8   # units: a diagonal's serif reaches at least this far past the stroke's corner, or the corner shows

CORNER = 20        # degrees: the outline turning by more at one point is a corner, by less a curve
BOTH_WAYS = 45     # degrees: a curve that turns this much to the left and to the right counts as a spine
STEPS = 24         # samples along each piece of a curve
OVER_OUT = 46      # units: how far a diagonal's slab reaches past the stroke on its outer side
OVER_IN = 50       # units: the same on the side the stroke leans out over
OVER_GROW = 0.10   # both grow by this share of the stem's width as the weight does

DIAGONAL = set("AKMNVWXYZkvwxyz")           # letters with diagonals: contrast would change their weight
RISING = set("AKMVWXYkvwxy")                # letters whose rising (/) strokes a pen draws thin; z's diagonal stays heavy
DIAGONAL_CONTRAST = 0.75  # how far a rising stroke is pulled toward the thin master: about the horizontals' contrast,
                          # as text serifs have it (their thin diagonals measure their bar weight plus a little)
HEAVY_CONTRAST = {"Z": 0.34, "z": 0.34}  # the falling-back diagonal of z: a sans draws it heavier than a stem
UPRIGHT_CONTRAST = 0.75  # the same for the upright strokes a pen draws thin: both of N's, M's first, U's second
NO_FOOT = {"a": (-1,), "d": (-1,), "đ": (-1,), "u": (-1,), "b": (1,), "ß": (1,), "G": (-1, 1)}  # sides where a foot would hit the bowl
EXTRA = "ßæœøþðđħŋŧŉĳŀĸÆŒØÞÐĐĦŊŦĲ"           # letters with no plain letter to copy their body from (see accents.py)
LETTERS = [*"ABCDEFGHIJKLMNOPQRSTUVWXYZ", *"abcdefghijklmnopqrstuvwxyz", "ı", "ȷ", *EXTRA]
LIGATURES = ["f_f", "f_i", "f_l", "f_f_i", "f_f_l"]  # drawn as single outlines in the base: they need serifs too
DIGITS = dict(zip(("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"), "0123456789"))
SYMBOLS = {"question", "questiondown", "ampersand", "dollar", "sterling", "Euro", "yen", "cent", "section", "at",
           "percent", "perthousand", "paragraph", "ordfeminine", "ordmasculine"}
DASHES = {"hyphen", "uni00AD", "endash", "emdash", "underscore"}
SMALL_CONTRAST = 0.5  # small figures (superiors, inferiors, fractions) are drawn sturdier, and take less contrast; so does
                      # &, and so do the dashes: text serifs draw a hyphen about 0.7 of a stem thick, not a hairline
ONE_REACH = 112    # the 1 stands on a wide base: text serifs make it 0.37 to 0.61 of the figure's height, half of ours
ONE_FLAG = 104     # and enters with a long flag
ONE_ROOM = {"thin": 59, "regular": 50, "black": 30}  # room on each side of its base
SMALL_SIZE = 0.6   # their serifs, as a share of the full-size figures' serifs
BEAKS = set("EFLTZzÆŒ237")                 # letters and figures whose bars end in a beak
MIDDLE_BEAK = 0.5  # E's and F's middle bar has a small beak above and below
LOW_BEAK = 0.8     # z's beaks, shorter than the capitals'
EXITS = set("adhiklmntuxıđħŀŉ") | {"f_i", "f_f_i", "f_l", "f_f_l"}  # italic letters whose last stroke runs out into the next letter
SLAB_LETTERS = {"l", "ŀ", "f_l", "f_f_l"}       # l stands on a foot, as h and k do: its flag tells it from I, its narrow foot from 1
ENTRIES = set("vwxy")                      # italic letters whose first diagonal starts with a flag, as a stem does
NARROW = {"A": 0.95, "V": 0.94, "W": 0.92, "X": 0.96, "v": 0.93, "w": 0.92, "y": 0.93, "M": 0.97}  # serifs widen the diagonal
                   # letters, so their strokes stand closer than the sans has them
X_NARROW = {"x": 0.88, "X": 0.95}  # x's strokes, the same way
X_WIDER = 0.05     # heavy strokes need more of the sans's width: this much for each stem width gained over Regular
X_HEAD = 0.93      # x's head is narrower than its foot
X_CROSS = 0.518    # where its strokes cross, as a share of its height: dead centre looks low
X_OFFSET = 0.022   # its thin stroke is broken: the halves stand this far apart, as a share of the height, because a line
                   # that passes behind a thick one looks bent when it is straight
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


def kin(name):
    """(figure, small) for a figure's glyph in any of its forms ("one.tf" is a 1, "uni2081" a small 1), or None."""
    plain, _, form = name.partition(".")
    if plain in DIGITS:
        return DIGITS[plain], form.startswith(("numr", "dnom"))
    if plain.startswith(("uni207", "uni208")) and plain[6:].isdigit():
        return plain[6:], True
    if plain.endswith("superior") and plain.removesuffix("superior") in DIGITS:
        return DIGITS[plain.removesuffix("superior")], True
    return None


def is_capital(char):
    """Capitals have slabs at the top where small letters have flags. The yen sign is a capital Y."""
    return char.isupper() or char.startswith("yen")


def area(points):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2


def measure(coords, flags, ends_of, names):
    """Stem width and horizontal-bar thickness, from the I and H of one master."""
    low = min(p[1] for p in names["I"])
    xs = [p[0] for p in names["I"] if abs(p[1] - low) < 2]  # the foot, so a slanted I isn't too wide
    ys = sorted({round(p[1]) for p in names["H"]})
    return max(xs) - min(xs), ys[-2] - ys[1]


def drawn(font):
    """The glyphs this script draws, by name: letters, ligatures, figures in every form, and symbols."""
    cmap = font.getBestCmap()
    names = [glyph_name(cmap, char) for char in LETTERS + LIGATURES]
    names += [n for n in font.getGlyphOrder() if kin(n) or n.partition(".")[0] in SYMBOLS | DASHES]
    names += ["onequarter", "onehalf", "threequarters", "onequarter.ss08", "onehalf.ss08", "threequarters.ss08"]
    return list(dict.fromkeys(n for n in names if n in font["glyf"].glyphs))


class Master:
    """One static instance of the font (a loaded TTFont), plus the letters' coordinates in it."""

    def __init__(self, source, wght):
        self.font = instantiateVariableFont(source, {"wght": wght}, inplace=False)
        self.glyf, self.cmap = self.font["glyf"], self.font.getBestCmap()
        self.coords, self.flags, self.advance = {}, {}, {}
        for name in drawn(self.font):
            glyph = self.glyf[name]
            if glyph.isComposite() or glyph.numberOfContours <= 0:
                continue
            self.coords[name] = [(float(x), float(y)) for x, y in glyph.coordinates]
            self.flags[name] = list(glyph.flags)
            self.advance[name] = self.font["hmtx"][name][0]

    def points(self, char):
        return self.coords[self.cmap[ord(char)]]

    def outline(self, name):
        """The glyph's contours as lists of (x, y, on)."""
        return [[(*self.coords[name][i], self.flags[name][i] & 1) for i in idx] for idx in contours(self.glyf[name])]

    def redraw(self, name, outline):
        """Give the glyph another outline: contours as lists of (x, y, on)."""
        points = [p for c in outline for p in c]
        glyph = Glyph()
        glyph.numberOfContours = len(outline)
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y, _ in points])
        glyph.flags = bytearray(on for _, _, on in points)
        glyph.endPtsOfContours = [sum(map(len, outline[:k + 1])) - 1 for k in range(len(outline))]
        self.glyf[name] = glyph
        self.coords[name] = [(x, y) for x, y, _ in points]
        self.flags[name] = [on for _, _, on in points]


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
            if not 0.45 * stem <= abs(c[0] - b[0]) <= 3.2 * stem:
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
            # an italic's falling strokes stand nearly upright, leaning a little against the slant (v, V, A)
            least = 0.02 if master.slant else LEAN
            if min(abs(m_left), abs(m_right)) < least or max(abs(m_left), abs(m_right)) > 2.5 or abs(m_left - m_right) > 0.4:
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
            if ld < 0.1:  # the pull folded the outline back on itself here: there is no direction to restore
                continue
            d = (d[0] / ld, d[1] / ld)
        if not flags[a] & 1:
            out[a] = (px - d[0] * lu, py - d[1] * lu)
        if not flags[b] & 1:
            out[b] = (px + d[0] * lv, py + d[1] * lv)
    return out


def is_dot(master, points):
    """A round dot (i, j, ?, !): solid, a little larger than a stem is wide. Thinned like a stroke it goes flat."""
    xs, ys = [x for x, _ in points], [y for _, y in points]
    wide, tall = max(xs) - min(xs), max(ys) - min(ys)
    return area(points) < 0 and max(wide, tall) < 1.3 * master.stem + 32 and wide < 1.5 * tall and len(points) >= 6


def corners(ring):
    """A contour's corners, as {index: degrees}: on-curve points where the outline turns by more than CORNER. Ink lies
    to the right of the way it runs, so a crotch, where white points into the ink, turns left: more than 0."""
    found = {}
    for i, p in enumerate(ring):
        if p[2]:
            a, b = ring[i - 1], ring[(i + 1) % len(ring)]
            turn = math.atan2(b[1] - p[1], b[0] - p[0]) - math.atan2(p[1] - a[1], p[0] - a[0])
            turn = math.degrees((turn + math.pi) % (2 * math.pi) - math.pi)
            if abs(turn) > CORNER:
                found[i] = turn
    return found


def pulls(masters, m, name):
    """How far contrast moves each of the glyph's points up or down: toward its place in the thin master.

    A curve's place in the thin master is where the thin curve runs in the same direction, near the same point. The
    point with the same number will not do: in some letters the base put it further along the curve in one master than
    in another (u's bowl beside the stem, e's counter at Black), and pulled there the curve buckles. A curve that turns
    both ways, as s's spine does, runs in one direction at several places, so there the point with the same number is
    used, as it is for the short curves that finish a stroke. A corner goes where the same corner is, except where two curves meet: it moves as they do."""
    thin, coords, flags = masters["thin"], m.coords[name], m.flags[name]
    want = [ty - y for (_, y), (_, ty) in zip(coords, thin.coords[name])]
    for idx in contours(m.glyf[name]):
        ring, light = ([(*c[i], flags[i] & 1) for i in idx] for c in (coords, thin.coords[name]))
        n = len(idx)
        if is_dot(m, [p[:2] for p in ring]):
            for i in idx:
                want[i] = 0
            continue
        if all(p[2] for p in ring):
            continue
        ends = list(corners(ring)) or [next(i for i in range(n) if ring[i][2])]
        for a, b in zip(ends, ends[1:] + [ends[0] + n]):
            if b - a < 2:
                continue
            at = [(a + j) % n for j in range(b - a + 1)]
            runs = pieces([ring[i] for i in at]), pieces([light[i] for i in at])
            if math.dist(runs[0][0][0], runs[0][-1][2]) < 1.2 * m.stem and len(ends) > 1:
                continue
            path = trace(runs[1], STEPS)
            turns = [q[2] - p[2] for p, q in zip(path, path[1:])]
            if min(sum(t for t in turns if t > 0), -sum(t for t in turns if t < 0)) > math.radians(BOTH_WAYS):
                continue
            for j in at[1:-1] if len(ends) > 1 or b - a < n else at[:-1]:
                q = piece_of(ring, at, j)
                start, control, end = runs[0][min(q, len(runs[0]) - 1)]
                if ring[j][2]:
                    way, y, s = math.atan2(control[1] - start[1], control[0] - start[0]), ring[j][1], q
                else:  # halfway along its piece a curve runs as the piece's two ends do
                    way, y, s = math.atan2(end[1] - start[1], end[0] - start[0]), quad(start, control, end, 0.5)[1], q + 0.5
                best = min((abs(math.remainder(p[2] - way, 2 * math.pi)) + 0.02 * abs(k / STEPS - s), p[1])
                           for k, p in enumerate(path) if abs(k / STEPS - s) <= 2.5)
                want[idx[j]] = best[1] - y
        for i, turn in corners(ring).items():
            if turn < 0 or ring[i - 1][2] or ring[(i + 1) % n][2]:
                continue
            # the points crowded round a crotch move with it, by what the two curves do a little way off
            crowd, beyond = [i], []
            for step in (-1, 1):
                j = i + step
                while math.dist(ring[j % n][:2], ring[i][:2]) < 0.4 * m.stem:
                    crowd.append(j % n)
                    j += step
                beyond.append(want[idx[j % n]])
            for j in crowd:
                want[idx[j]] = sum(beyond) / 2
        for j in range(n):  # a point along a straight edge stays on it, wherever on the edge the thin master has it
            a, b, c = ring[j - 1], ring[j], ring[(j + 1) % n]
            if a[2] and b[2] and c[2] and j not in corners(ring):
                t = math.dist(a[:2], b[:2]) / max(1e-6, math.dist(a[:2], b[:2]) + math.dist(b[:2], c[:2]))
                want[idx[j]] = lerp((want[idx[j - 1]],) * 2, (want[idx[(j + 1) % n]],) * 2, t)[0]
    return want


def level_only(m, name, want):
    """The same pulls, kept where the outline runs level and let go as it steepens. The strokes of & cross on the slant:
    thinned up and down there, the thick one loses its straight sides."""
    coords, flags = m.coords[name], m.flags[name]
    want = list(want)
    for idx in contours(m.glyf[name]):
        ring = [(*coords[i], flags[i] & 1) for i in idx]
        turns = corners(ring)
        for j, i in enumerate(idx):
            (ax, ay, _), (bx, by, _) = ring[j - 1], ring[(j + 1) % len(ring)]
            along, up = bx - ax - m.slant * (by - ay), by - ay
            want[i] *= 0 if j in turns else (along ** 2 / (along ** 2 + up ** 2)) ** 2
    return want


def piece_of(ring, at, j):
    """Which of the run's quadratics the point j of the ring starts (an on-curve point) or controls."""
    q = -1
    for i, before in zip(at, [None] + at):
        if before is not None and (ring[i][2] == 0 or ring[before][2]):
            q += 1
        if i == j:
            return q + 1 if ring[i][2] and before is not None else max(q, 0)
    raise ValueError(j)


def add_contrast(masters, name, only=None, amount=CONTRAST):
    """Thin the horizontal strokes by pulling each master toward the thin one. `only` limits it to those points: a
    diagonal letter's slanted edges keep their weight, but its cuts and bars still land at the same heights as everyone's.
    The pull runs along the font's slant, so an italic's stems and cuts keep their lean, and differs from point to point, so a curve that ran smoothly through a point is lined up
    again afterwards."""
    for m in masters.values():
        if m is masters["thin"]:
            continue
        smooth = smooth_points(m.coords[name], m.flags[name], m.glyf[name])
        want = pulls(masters, m, name)
        if name.startswith("ampersand"):
            want = level_only(m, name, want)
        m.coords[name] = [(x + m.slant * want[i] * amount, y + want[i] * amount) if only is None or i in only else (x, y)
                          for i, (x, y) in enumerate(m.coords[name])]
        m.coords[name] = keep_smooth(m.coords[name], m.flags[name], smooth)


def rising_strokes(master, name, least=LEAN):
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
            if least <= s - master.slant <= 2.5:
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


def thin_rising(masters, name, amount=DIAGONAL_CONTRAST):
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
            want = width + (thin_width - width) * amount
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


def slide(point, along, dx, slant):
    """The corner where a stem's edge meets the line to `along`, after the edge has moved sideways by dx. A level line
    takes it straight sideways."""
    (x, y), (ox, oy) = point, along
    across = (ox - x) - slant * (oy - y)
    t = dx / across if abs(across) > 1 else 1
    return (x + t * (ox - x), y + t * (oy - y)) if abs(t) < 0.5 else (x + dx, y)


def thin_upright(masters, char, name):
    """The upright strokes a pen draws thin: both of N's stems, M's first, U's second. Two heavy stems beside a heavy
    diagonal make N the darkest letter in a line, and a U with two reads as a sans letter with feet. The outer edge
    of a stem moves as well as the inner one in U, so its counter stays centred."""
    regular = masters["regular"]
    thin = masters["thin"].stem
    flat = [x - regular.slant * y for x, y in regular.coords[name]]
    left, right = min(flat), max(flat)
    stem, n = regular.stem, len(flat)
    ys = [y for _, y in regular.coords[name]]
    for m in masters.values():
        lose = (m.stem - thin) * UPRIGHT_CONTRAST
        if lose <= 0:
            continue
        old = m.coords[name]
        c = list(old)
        if char in "NM":
            for edge, way in [(left + stem, -1)] + ([(right - stem, 1)] if char == "N" else []):
                on_edge = lambda i: abs(flat[i % n] - edge) < 9
                for i in range(n):
                    along = [j for j in (i - 1, i + 1) if on_edge(j) and abs(ys[j % n] - ys[i]) > 20]
                    if not on_edge(i) or not along:
                        continue
                    other = old[(2 * i - along[0]) % n]  # the edge that leaves the stem here: the corner slides along it
                    c[i] = slide(old[i], other, way * lose, m.slant)
        else:  # U
            tops = sorted((i for i in range(n) if ys[i] > max(ys) - 3), key=lambda i: flat[i])
            inside = {(tops[1] + j) % n for j in range((tops[2] - tops[1]) % n + 1)}
            middle = (left + right) / 2
            for i, (x, y) in enumerate(old):
                share = min(1.0, max(0.0, (flat[i] - middle) / (right - stem - middle)))
                share = share * share * (3 - 2 * share)  # eases in from the bottom of the bowl, so the curve stays round
                c[i] = (x + (share if i in inside else -share) * lose / 2, y)
        m.coords[name] = c


def thin_width(m, char):
    """The width, measured level, of x's thin stroke in the base: the mean of its two ends."""
    pts = m.points(char)
    top, low = max(y for _, y in pts), min(y for _, y in pts)
    row = lambda v: sorted(x for x, y in pts if abs(y - v) < 2)
    return (row(top)[3] - row(top)[2] + row(low)[1] - row(low)[0]) / 2


def cross(masters, m, name, char):
    """x and X drawn anew from their two strokes' widths and places: twelve points, clockwise from the left waist.

    Next to six text serifs (Charter, Georgia, Iowan and others) the x with serifs hung on the sans strokes came out a
    fifth too wide, its two heads stood three times as far apart, and its thin stroke ran straight through, which
    looks bent. Here the strokes stand closer, more so at the head than at the foot, they cross just above the middle,
    and the thin one is broken: its upper half sits a little right of its lower half."""
    pts = m.outline(name)[0]
    top, low = max(p[1] for p in pts), min(p[1] for p in pts)
    row = lambda y: sorted(p[0] for p in pts if p[2] and abs(p[1] - y) < 2)
    (tl0, tl1, tr0, tr1), (bl0, bl1, br0, br1) = row(top), row(low)
    height, lean = top - low, m.slant
    flat = lambda x, y: x - lean * (y - low)
    heads = [flat(x, top) for x in (tl0, tl1, tr0, tr1)]
    centre = (heads[0] + heads[3] + bl0 + br1) / 4
    heavy, light = (tl1 - tl0 + br1 - br0) / 2, (tr1 - tr0 + bl1 - bl0) / 2
    light += (masters["thin"].light[char] - light) * DIAGONAL_CONTRAST if m is not masters["thin"] else 0
    share = X_NARROW[char] + X_WIDER * max(0, m.stem / masters["regular"].stem - 1)
    place = lambda a, b, s: centre + ((a + b) / 2 - centre) * s
    hl, hr = place(heads[0], heads[1], share * X_HEAD), place(heads[2], heads[3], share * X_HEAD)
    fl, fr = place(bl0, bl1, share), place(br0, br1, share)
    split = X_OFFSET * height
    at = lambda x, y: (x + lean * (y - low), y)
    H = [(at(hl + d * heavy / 2, top), at(fr + d * heavy / 2, low)) for d in (-1, 1)]     # the heavy stroke's two edges
    mid = low + X_CROSS * height
    # each half of the thin stroke runs from its own end to the heavy stroke's middle at the crossing, plus its offset
    core = hl + (fr - hl) * (top - mid) / height
    U = [(at(hr + d * light / 2, top), at(core + split / 2 + d * light / 2, mid)) for d in (-1, 1)]
    D = [(at(fl + d * light / 2, low), at(core - split / 2 + d * light / 2, mid)) for d in (-1, 1)]
    waist_l, waist_r = meet(*H[0], *D[0]), meet(*H[1], *U[1])
    crotch_t, crotch_b = meet(*H[1], *U[0]), meet(*H[0], *D[1])
    ring = [waist_l, H[0][0], H[1][0], crotch_t, U[0][0], U[1][0], waist_r, H[1][1], H[0][1], crotch_b, D[1][0], D[0][0]]
    shift = min(flat(x, y) for x, y in ring) - min(heads[0], bl0)
    m.redraw(name, [[(x - shift, y, 1) for x, y in ring]])
    m.advance[name] += (max(flat(x, y) for x, y in ring) - shift) - max(heads[3], br1)


def narrow(m, name, share):
    """Stand a diagonal letter's strokes closer together. The whole letter is squeezed, then each sloping or upright
    edge moves back out by what its stroke lost, and the corners go where the edges now meet."""
    outline = m.outline(name)
    flat = [x - m.slant * y for c in outline for x, y, _ in c]
    left, right = min(flat), max(flat)
    back = m.stem * 1.12 * (1 - share) / 2
    new = []
    for c in outline:
        pts = [(left + m.slant * y + (x - m.slant * y - left) * share, y) for x, y, _ in c]
        edges = []
        for p, q in zip(pts, pts[1:] + pts[:1]):
            # the ink lies to the right of the way an outline runs: an edge going up is a stroke's left edge
            move = 0 if abs(q[1] - p[1]) < 20 else -back if q[1] > p[1] else back
            edges.append(((p[0] + move, p[1]), (q[0] + move, q[1])))
        new.append([(*(meet(*edges[k - 1], *edges[k]) or edges[k][0]), 1) for k in range(len(pts))])
    lead = left - min(x - m.slant * y for c in new for x, y, _ in c)
    new = [[(x + lead, y, on) for x, y, on in c] for c in new]
    m.redraw(name, new)
    m.advance[name] -= (right - left) - (max(x - m.slant * y for c in new for x, y, _ in c) - left)


def plain_one(m, name, k=0):
    """The 1 as a plain stem, which then gets a flag and a foot like the letters'. The base's 1 has a curved nose
    that contrast thins to a beak no other glyph has, and its tabular form stands on a sans slab. `k` is the 1's
    contour, for the fractions. Returns its serifs, as find() does."""
    outline = m.outline(name)
    pts = [(x - m.slant * y, y, on) for x, y, on in outline[k]]
    top, low = max(p[1] for p in pts), min(p[1] for p in pts)
    right = max(x for x, y, on in pts if on and abs(y - top) < 2)
    left = max(x for x, y, on in pts if on and x < right - 10 and 0.1 < (y - low) / (top - low) < 0.93)
    at = lambda x, y: (x + m.slant * y, y, 1)
    outline[k] = [at(left, low), at(left, top), at(right, top), at(right, low)]
    m.redraw(name, outline)
    return [(k, 3, "foot", -1), (k, 3, "foot", 1), (k, 1, "head", -1)]


def splice(outline, k, first, count, new):
    """The outline with `count` points of contour k, from index `first` on (round past its end), replaced by `new`."""
    ring = outline[k][first:] + outline[k][:first]
    return outline[:k] + [new + ring[count:]] + outline[k + 1:]


def add_beaks(masters, name, char):
    """Give the letter's horizontal bars their beaks. The bars' ends are found on Regular: short upright edges between
    two level ones. A bar at the letter's top hangs its beak, one at the foot raises it, one between has a small one
    on both sides."""
    regular = masters["regular"]
    outline = regular.outline(name)
    ys = [y for c in outline for _, y, _ in c]
    top, low = max(ys), min(ys)
    level = lambda p, q: p[2] and q[2] and abs(p[1] - q[1]) <= 3
    ends = []
    for k, c in enumerate(outline):
        n = len(c)
        if area([p[:2] for p in c]) > 0:
            continue
        for i in range(n):
            o, a, b, d = c[i - 1], c[i], c[(i + 1) % n], c[(i + 2) % n]
            rise = b[1] - a[1]
            if a[2] and b[2] and 0.35 * regular.bar < abs(rise) < 1.5 * regular.bar \
                    and abs(b[0] - a[0] - regular.slant * rise) <= 3 and level(o, a) and level(b, d):
                side = 1 if rise < 0 else -1  # a clockwise outline runs down its right-hand edges
                for j, y in ((i, a[1]), ((i + 1) % n, b[1])):
                    if min(abs(y - top), abs(y - low)) > 4:
                        whole = min(abs(q[1] - v) for q in (a, b) for v in (top, low)) <= 4
                        into = 1 if y == max(a[1], b[1]) else -1
                        ends.append((k, j, side, into, 1.0 if whole else MIDDLE_BEAK, j != i))
    ends.sort(key=lambda e: (e[0], -e[1]))  # from the last point back, so the indices ahead stay right
    for m in masters.values():
        outline = m.outline(name)
        width = max(x for c in outline for x, _, _ in c) - min(x for c in outline for x, _, _ in c)
        for k, j, side, into, share, after in ends:
            x, y = m.outline(name)[k][j][:2]
            facing = [(q[1] - y) * into for c in m.outline(name) for q in c
                      if q[2] and (q[1] - y) * into > 5 and abs(q[0] - x - m.slant * (q[1] - y)) < 0.3 * width]
            hang = (BEAK_LEAST + BEAK_DROP * m.stem) * share * (LOW_BEAK if char == "z" else 1)
            hang = min([hang] + [g * 0.75 * share / (1 + MIDDLE_BEAK) for g in facing])
            new = beak((x, y), side, into, m.hair, hang, m.slant)
            c = m.outline(name)[k]
            stop = c[(j + (1 if after else -1)) % len(c)][0]  # the bracket ends where the bar meets the stem
            new[-1] = (max(new[-1][0], stop) if side > 0 else min(new[-1][0], stop), *new[-1][1:])
            # `beak` runs from the bar's end inward: that is the outline's way when the inner corner comes second
            outline = splice(outline, k, j, 1, new if after else new[::-1])
            if j == 0:
                pass
            else:  # splice turns the contour to start at j: turn it back
                c = outline[k]
                outline[k] = c[len(c) - j:] + c[:len(c) - j]
        m.redraw(name, outline)
    return len(ends)


def borrow(m, name, donor):
    """Italic a's outline with the inside of its bowl taken from d, whose bowl is the same: the points between the
    bowl's lowest and rightmost points."""
    a, d = m.outline(name), m.outline(m.cmap[ord(donor)])
    dx = a[0][8][0] - d[0][0][0]
    return [a[0][:9] + [(x + dx, y, on) for x, y, on in d[0][1:5]] + a[0][15:]] + a[1:]


def dollar(m, name):
    """The dollar as the letter S, which it is in the base too, with a short bar above and one below. In the base's
    italic the points of its spine differ between masters, and would fold as the strokes thin."""
    outline = m.outline(name)
    pts = [p for c in outline for p in c if p[2]]
    bars = []
    for end, into in ((max(p[1] for p in pts), -1), (min(p[1] for p in pts), 1)):
        x0, x1 = sorted(p[0] for p in pts if abs(p[1] - end) < 4)
        s = [y for _, y, _ in m.outline("S")[0]]
        inner = (max(s) if into < 0 else min(s)) + into * m.hair / 2
        dx = m.slant * (inner - end)
        bar = [(x0, end, 1), (x1, end, 1), (x1 + dx, inner, 1), (x0 + dx, inner, 1)]
        bars.append(bar if into < 0 else bar[::-1])
    m.redraw(name, [m.outline("S")[0]] + bars)


def last_stroke(regular, name):
    """Where the letter's last stem or leg comes down to the baseline, whatever ends it there (a flat cut, or the tail
    of l and t): (contour, lower end of its right edge, last point before its left edge goes up, whether a bowl joins
    there), as point indices on Regular. The second can run past the contour's length."""
    best = None
    for k, c in enumerate(regular.outline(name)):
        n = len(c)
        drop = lambda i: c[(i - 1) % n][1] - c[i % n][1] if c[i % n][2] and c[(i - 1) % n][2] else 0
        for i in range(n):
            if drop(i) > 120 and c[i][1] < 200 and (best is None or c[i][0] > best[0]):
                best = (c[i][0], k, i)
    _, k, lower = best
    c = regular.outline(name)[k]
    n = len(c)
    way = lambda p, q: math.atan2(q[1] - p[1], q[0] - p[0])
    for j in range(lower + 1, lower + n):
        p, q, r = (c[(j + d) % n] for d in (-1, 0, 1))
        bend = (way(q, r) - way(p, q) + math.pi) % (2 * math.pi) - math.pi
        if q[2] and r[2] and r[1] - q[1] > 120:
            return k, lower, j, False
        if q[2] and 20 < q[1] < 200 and q[0] < c[lower][0] and abs(bend) > math.radians(50) and not (p[2] and r[2]):
            return k, lower, j, True
    raise ValueError(f"{name}: no last stroke")


def end_stroke(masters, name, plain=False):
    """End a letter's last stroke anew: with an exit stroke, or with a plain cut on the baseline that then gets a
    foot (`plain`). Where the stroke joins a bowl low down (a d u), the exit's turn starts at that joint."""
    k, lower, last, joint = last_stroke(masters["regular"], name)
    for m in masters.values():
        outline = m.outline(name)
        c = outline[k]
        n = len(c)
        above, below, turn, after = c[(lower - 1) % n], c[lower], c[last % n], c[(last + 1) % n]
        right = lambda y: line_x(above, below, y)
        slope = (above[0] - below[0]) / (above[1] - below[1])
        left = (lambda y: turn[0] + slope * (y - turn[1])) if joint else (lambda y: line_x(turn, after, y))
        # a short leg (k, x at Black) turns no higher than its own edge allows
        end = [(right(0), 0, 1), (left(0), 0, 1)] if plain else \
            exit_stroke(right, left, m.stem, m.hair, turn[1] if joint else None, 0.55 * after[1])
        m.redraw(name, splice(outline, k, lower, last - lower + 1, end))


def round_heel(masters, name):
    """Italic b's stem runs into its bowl in one curve at the bottom left, as a pen writes it, in place of the sans's
    spur. The curve replaces the points from the bowl's lowest one to the end of the stem's left edge."""
    regular = masters["regular"]
    c = regular.outline(name)[0]
    n = len(c)
    cut = next(i for i in range(n) if abs(c[i][1]) < 3 and abs(c[(i + 1) % n][1]) < 3 and c[(i + 1) % n][0] < c[i][0])
    start = next(cut - j for j in range(n) if c[(cut - j) % n][2] and c[(cut - j) % n][1] < -5)
    for m in masters.values():
        outline = m.outline(name)
        c = outline[0]
        low, l0, l1 = c[start % n], c[(cut + 1) % n], c[(cut + 2) % n]
        # a quarter of an ellipse, as two quadratics, from the bowl's lowest point to where its inside is widest
        corner = (line_x(l0, l1, low[1]), low[1])
        heel = min(outline[1], key=lambda q: q[0] - m.slant * q[1])[1]
        side = (line_x(l0, l1, heel), heel)
        quarter = lambda q: lerp(q, corner, math.tan(math.pi / 8))
        middle = [corner[i] + (1 - math.sqrt(0.5)) * (side[i] + low[i] - 2 * corner[i]) for i in (0, 1)]
        m.redraw(name, splice(outline, 0, start % n, cut + 2 - start,
                              [low, (*quarter(low), 0), (*middle, 1), (*quarter(side), 0), (*side, 1)]))


def curl(masters, name):
    """End the italic y's thin tail in a curl to the left, as the j's ends, in place of a flat cut under the line."""
    regular = masters["regular"]
    c = regular.outline(name)[0]
    n = len(c)
    low = min(p[1] for p in c)
    cut = next(i for i in range(n) if abs(c[i][1] - low) < 3 and abs(c[(i + 1) % n][1] - low) < 3 and c[(i + 1) % n][0] < c[i][0])
    for m in masters.values():
        outline = m.outline(name)
        c = outline[0]
        r1, r0, l0, l1 = (c[(cut + d) % n] for d in (-1, 0, 1, 2))
        end = tail(lambda y: line_x(r1, r0, y), lambda y: line_x(l0, l1, y), r0[1], m.stem, m.hair)
        m.redraw(name, splice(outline, 0, cut, 2, end))


def seat_bar(masters, name):
    """Serif G's upright gets a stem's top, with a slab on both sides, in place of the sans's long crossbar. Returns the
    slab's serifs, as find() does."""
    regular = masters["regular"]
    c = regular.outline(name)[0]
    n = len(c)
    # the bar's left end: an upright edge half way up, from its underside to its top
    end = next(i for i in range(n) if c[i][2] and c[(i + 1) % n][2]
               and abs(c[i][0] - c[(i + 1) % n][0] - regular.slant * (c[i][1] - c[(i + 1) % n][1])) < 3
               and 0.5 * regular.bar < c[(i + 1) % n][1] - c[i][1] < 1.5 * regular.bar and 200 < c[i][1] < 450)
    for m in masters.values():
        outline = m.outline(name)
        c = outline[0]
        stem = c[end - 1][0] - m.slant * c[end - 1][1]  # where the underside meets the upright
        top = c[(end + 1) % n]
        c[(end + 1) % n] = (stem + m.slant * top[1], top[1], 1)
        del c[end]
        m.redraw(name, outline)
    return [(0, end, "head", -1), (0, end, "head", 1)]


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


def foot(x, y, up, side, reach, inner, bar, stem, slant, edge=None, run=None):
    """A stem's foot (or a capital's head), in the same hand as the flag: a thin rounded tip on a flat edge, and one
    hollow bracket sweeping from the tip up into the stem. `up` is 1 for a foot and -1 for a head. `run` is the length of
    a diagonal's edge, which can be short."""
    tip = bar * FOOT_TIP + 4
    if run:
        tip = min(tip, max(FOOT_TIP_MIN, run / 2))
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
    if (far[0] - cove[0]) * side < FLAT_TOP:  # thin as it gets and still short: it reaches further out instead
        far = (cove[0] + side * FLAT_TOP, y)  # (Serif Italic y's tail serif at Black kept 4 units and hooked)
    # The bracket is one curve from the stem down to the tip's top, so it must end further out than it starts. A
    # stroke that leans out over its serif can start further out than the tip reaches (Serif Italic y's tail and v's
    # right arm, at Black): the curve runs past its end and turns back. It climbs the stem only as far as stays
    # inside the tip's end.
    while (far[0] - root[0]) * side < BRACKET_IN and height > tip + BRACKET_MIN:
        height = max(tip + BRACKET_MIN, height - 2)
        cove, root, shift = bracket(height)
    if (far[0] - cove[0]) * side < FLAT_TOP:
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


def grow(master, name, serifs, caps, overhangs, bad=None, reaches=None):
    """New contours for one master. `overhangs` maps the index of a diagonal's serif to how far its tip reaches past the
    stroke. `bad`, if given, collects the indices of those that do not hold together. `reaches` gives a kind of
    serif ("foot", "head") another reach than REACH."""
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
        reach = min([(reaches or {}).get(kind, REACH)] + [g * SHARE for g in gap])
        if gap and not far:  # a leg opposite that leans this way (k, R) takes some of the gap with its own edge
            lost = [abs(f[1]) * (master.bar * FOOT_TIP + 4) for _, _, kind2, side2, *f in serifs
                    if f and kind2 == kind and side2 == -side]
            reach = min(reach, max(0, min(gap) - max(lost, default=0)) * SHARE)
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
        if far:  # from past the stroke's edge, at the height of the tip's top, to past its corner
            lean = slant * (1 if kind == "foot" else -1) * side * (master.bar * FOOT_TIP + 4)
            reach = max(CORNER_COVER, min([overhangs[len(drawn)] + lean] + [g * SHARE for g in gap]))
        into = 1 if kind == "foot" else -1  # from the cut into the stroke
        if kind == "foot":
            shape = foot(x, y, 1, side, reach, inner, master.bar, master.stem, slant, edge, run)
        elif caps or (far and not master.slant):
            shape = foot(x, y, -1, side, reach, inner, master.bar, master.stem, slant, edge, run)
        else:
            shape = flag(x, y, side, reach, inner, master.bar, master.stem, slant, edge)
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
        short = far and run < 2 * FOOT_TIP_MIN  # no room for a bracket before the edge ends
        folded = len(shape) == 8 and (shape[1][0] - shape[5][0]) * side < FLAT_TOP / 2  # the tip could not keep a flat top
        if far and bad is not None and (crosses(shape) or not flat or short or folded
                                        or not (0 if master.slant else LEAN) <= abs(slant) <= 2.5):
            bad.add(len(drawn))  # a diagonal serif that does not hold together at this weight is dropped everywhere
        if area(shape) > 0:
            shape.reverse()
        drawn.append(shape)
    return drawn


def covered(far, kind, side):
    """True for the side of a diagonal's end that the stroke leans out over at flatter than 45 degrees. The stroke's
    edge meets a serif there at so sharp an angle that only a sliver of the serif shows."""
    return bool(far) and far[1] * (1 if kind == "foot" else -1) * side > FLAT_ARM


def balance(masters, serifs):
    """{master: {serif index: overhang}} for the slabs at a diagonal stroke's end: how far each reaches past the stroke.

    Measured from the stroke's corner, as a stem's foot is, the slab came out lopsided: the stroke leans out over one
    side and covers most of it, and leans away from the other. v's outer serifs stuck out 73 units and its inner ones
    40 at Regular and 15 at Black, x's heads had no inner serif at all, and the long outer ones made every diagonal
    letter a tenth too wide. Text serifs draw the two sides about equal, the inner a little longer (Charter's x: 0.10
    and 0.14 of its height)."""
    out = {key: {} for key in masters}
    for a, (k, i, kind, side, *far) in enumerate(serifs):
        if not far:
            continue
        into = 1 if kind == "foot" else -1
        under = far[1] * into * side > 0  # the stroke leans out over this side
        for key, m in masters.items():
            out[key][a] = (OVER_IN if under else OVER_OUT) + OVER_GROW * (m.stem - masters["regular"].stem)
    return out


def room(master, name, shapes, char, before, key):
    """(shift, wider): how far to move the outline right and how much to widen the advance so every serif keeps
    LEAST of room. Italics are measured with the slant taken out: a slanted stem's top corner sits far right of its
    foot, so its bounding box says nothing about the room next to the neighbouring letter, whose outline slants
    the same way. There the room a side lacks is first taken from the other side's spare room, by moving the
    outline, and the advance grows only by what is still missing. `before` is the outline as it was before its
    strokes got their endings."""
    lean = master.slant
    flat = lambda x, y: x - lean * y
    xs = [flat(x, y) for x, y in master.coords[name]]
    old = [flat(x, y) for x, y in before]
    for shape in shapes:
        for j, (px, py, on) in enumerate(shape):
            if on:
                xs.append(flat(px, py))
            else:  # a curve's widest point is a quarter of the way past its control point
                before, after = shape[j - 1], shape[(j + 1) % len(shape)]
                xs.append((flat(before[0], before[1]) + 2 * flat(px, py) + flat(after[0], after[1])) / 4)
    new_l, new_r = min(xs), max(xs)
    advance = master.advance[name]
    if DIGITS.get(name.partition(".")[0]) == "1":  # centred like the 0, whose slant puts it off centre at the baseline
        zero = next(n for n in (name.replace("one", "zero"), "zero") if n in master.coords)
        around = [flat(x, y) for x, y in master.coords[zero]]
        aside = (master.advance[zero] - max(around) - min(around)) / 2
        have = advance - (new_r - new_l)
        size = 0 if ".tf" in name else 1 if "." not in name or name.startswith("one.ss") else SMALL_SIZE
        total = max(have, 2 * ONE_ROOM[key] * size)  # (a tabular figure's width is set)
        return total / 2 - aside - new_l, total - have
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


def small(m):
    """The master as the small figures see it: their serifs are drawn smaller."""
    m = copy.copy(m)
    m.stem, m.bar = m.stem * SMALL_SIZE, m.bar * SMALL_SIZE
    return m


def reshape(masters, name, char, italic):
    """Everything that changes a glyph's own strokes, before serifs are hung on them. Returns the serifs it needs, as
    find() lists them, the reach they need if it is not REACH, and whether they are drawn at the small figures' size."""
    regular = masters["regular"]
    figure, tiny = kin(name) or (None, False)
    fraction = {"onehalf": 1, "onequarter": 1, "threequarters": 3}.get(name.partition(".")[0])
    if figure or fraction or name.partition(".")[0] in SYMBOLS - {"yen"} | DASHES:
        tiny = tiny or bool(fraction)
        serifs = []
        if figure == "1" or fraction == 1:
            serifs = [plain_one(m, name) for m in masters.values()][0]
        if name.startswith("dollar"):
            for m in masters.values():
                dollar(m, name)
            return [], None, False
        beaks = figure in BEAKS and not tiny
        found = figure == "4" and [(k, i, "foot", side) for k, c in enumerate(regular.outline(name))
                                   for i in range(len(c)) for side in (-1, 1)
                                   if c[i][1] == c[(i + 1) % len(c)][1] == min(y for _, y in regular.coords[name])]
        sturdy = tiny or name.partition(".")[0] in {"ampersand"} | DASHES
        add_contrast(masters, name, amount=SMALL_CONTRAST if sturdy else CONTRAST)
        if beaks:
            add_beaks(masters, name, figure)
        size = SMALL_SIZE if tiny else 1
        reach = {"foot": (ONE_REACH if figure != "4" else REACH) * size, "head": ONE_FLAG * size}
        return serifs or found or [], reach, tiny
    levels = regular.levels
    if name.startswith("yen"):  # some of its forms are as tall as the lower figures
        levels = [max(y for _, y in regular.coords[name]), *levels]
    if char in X_NARROW:
        for m in masters.values():
            cross(masters, m, name, char)
    elif char in NARROW:
        for m in masters.values():
            narrow(m, name, NARROW[char])
    if char in SLAB_LETTERS and not italic:
        end_stroke(masters, name, plain=True)
    if char == "a" and italic:
        # its bowl is d's; the base drew the inside of it with other points at Thin than at Regular
        for m in masters.values():
            m.redraw(name, borrow(m, name, "d"))
    diagonal = char in DIAGONAL
    serifs = seat_bar(masters, name) if char == "G" else find(regular, name, levels)
    if diagonal or char == "R" or name.startswith("yen"):
        have = {(k, i, side) for k, i, _, side, *_ in serifs}  # a slanted stem is not also a diagonal stroke
        serifs += [d for d in find_diagonal(regular, name, levels) if (d[0], d[1], d[3]) not in have]
    add_contrast(masters, name, flat_edges(regular, name) if diagonal else None)
    if char in RISING - set(X_NARROW) or char in HEAVY_CONTRAST or name.startswith("yen"):
        thin_rising(masters, name, HEAVY_CONTRAST.get(char, DIAGONAL_CONTRAST))
    if char in ("N", "M", "U"):
        thin_upright(masters, char, name)
    serifs = [s for s in serifs if not (s[2] == "foot" and s[3] in NO_FOOT.get(char, ())) and not covered(s[4:], s[2], s[3])]
    if not is_capital(char):
        serifs = [s for s in serifs if s[2] == "foot" or s[3] == -1 or len(s) > 4]
        if italic:
            coords = regular.coords[name]
            first = min((i for _, i, kind, *far in serifs if kind == "head" and len(far) > 1),
                        key=lambda i: coords[i][0], default=None)
            under = min(regular.low)
            foot_y = lambda k, i: coords[contours(regular.glyf[name])[k][i]][1]
            serifs = [s for s in serifs if (s[2] == "foot" and char != "y" and abs(foot_y(s[0], s[1]) - under) < 4) or
                      (s[2] == "head" and (len(s) == 4 or (char in ENTRIES and s[1] == first and s[3] == -1)))]
    return serifs, None, False


def build(source, out_stem, italic):
    font = TTFont(source)
    prepare(font)  # the base's masters number some glyphs' points differently, which would fold them at mid weights
    masters = {key: Master(font, w) for key, w in MASTERS.items()}
    regular = masters["regular"]
    for m in masters.values():
        m.slant = math.tan(math.radians(-font["post"].italicAngle))
        m.stem, m.bar = measure(None, None, None, {"I": m.points("I"), "H": m.points("H")})
        m.hair = m.bar + (masters["thin"].bar - m.bar) * CONTRAST  # a horizontal stroke, once thinned
        m.light = {c: thin_width(m, c) for c in X_NARROW}
    low = {0, min(p[1] for p in regular.points("p"))}
    levels = [*(max(p[1] for p in regular.points(c)) for c in "xHd"), *low]
    for m in masters.values():
        m.low, m.levels = low, levels
    glyf, gvar, hmtx = font["glyf"], font["gvar"], font["hmtx"]
    late = glyph_name(regular.cmap, "ŉ")
    for m in masters.values():  # the apostrophe, then n's own drawing: the base gives this letter another one
        apart = m.advance[late] - m.advance["n"]
        m.redraw(late, [m.outline(late)[0]] + [[(x + apart, y, on) for x, y, on in c] for c in m.outline("n")])
    changed, detail = {}, {}
    chars = {glyph_name(regular.cmap, c): c for c in LETTERS + LIGATURES}
    for name in regular.coords:
        char = chars.get(name, name)
        before = {key: list(m.coords[name]) for key, m in masters.items()}
        serifs, reaches, tiny = reshape(masters, name, char, italic)
        caps = is_capital(char)
        pens = {key: small(m) if tiny else m for key, m in masters.items()}
        broken = set()
        over = balance(masters, serifs)
        for key, m in pens.items():
            grow(m, name, serifs, caps, over[key], broken, reaches)
        if broken:
            serifs = [x for n, x in enumerate(serifs) if n not in broken]
            build.dropped = getattr(build, "dropped", 0) + len(broken)
            over = balance(masters, serifs)
        shapes = {key: grow(m, name, serifs, caps, over[key], reaches=reaches) for key, m in pens.items()}
        if italic and char in EXITS:
            end_stroke(masters, name)
        if italic and char == "y":
            curl(masters, name)
        if italic and char == "b":
            round_heel(masters, name)
        if char in BEAKS:
            add_beaks(masters, name, char)
        moves = {key: room(m, name, shapes[key], char, before[key], key) for key, m in masters.items()}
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
        flags = list(regular.flags[name])
        ends = list(regular.glyf[name].endPtsOfContours)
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
    for src, italic in (("base-variable.ttf", False), ("base-variable-italic.ttf", True)):
        font, changed = build(SRC / src, "ComposeSerif", italic)
        if "HVAR" in font:
            del font["HVAR"]  # advances now live in gvar's phantom points
        rename(font, "Compose Serif", italic)
        path = FILES["SerifItalic" if italic else "Serif"]
        save(font, path)
        print(path.relative_to(ROOT))
        print(f"{sum(1 for v in changed.values() if v[2])} letters with serifs, {len(changed)} with changes"
              f", {getattr(build, 'dropped', 0)} diagonal serifs dropped")
        build.dropped = 0
        print("  serifs on:", "; ".join(f"{k}: {build.detail[k]}" for k, v in sorted(changed.items()) if v[2]))


if __name__ == "__main__":
    main()
