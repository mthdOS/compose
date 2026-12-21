"""Make the masters of a variable font agree on how their outline points are numbered.

The base's italic X, Ẋ and a few other glyphs number the heavy master's points differently from the Regular master's
(one extra straight point, and a different starting corner), so every weight between the masters folds in on itself.
`repair` drops the redundant straight point and turns the heavy master's contour so the points match."""
import math
from pathlib import Path

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables._g_v_a_r import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont


EDGE = 60       # edges shorter than this say nothing about which way a stroke runs
TURN = 50       # degrees: an edge that turns more than this between masters means the points are not matched
STRAIGHT = 4    # degrees: an on-curve point that bends the outline less than this adds nothing but an index
ITALIC = Path(__file__).resolve().parent.parent / "sources" / "base" / "base-variable-italic.ttf"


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


def put(font, name, new, advances=None, overlap=False):
    """Write a simple glyph from its contours in the three masters: new is a list of (regular, thin, heavy) contours.
    advances is None to keep the glyph's phantom-point deltas, else the (regular, thin, heavy) advance widths.
    overlap marks the contours as overlapping, for glyphs whose parts are drawn over each other."""
    glyf, gvar = font["glyf"], font.get("gvar")  # a static font (Mono) has no gvar: its three masters are the same
    rows = [[p for c in new for p in c[k]] for k in range(3)]
    ends, total = [], -1
    for c in new:
        total += len(c[0])
        ends.append(total)
    fresh = Glyph()
    fresh.numberOfContours = len(ends)
    fresh.coordinates = GlyphCoordinates([(x, y) for x, y, _ in rows[0]])
    fresh.flags = bytearray(on for _, _, on in rows[0])
    if overlap:
        fresh.flags[0] |= 0x40
    fresh.endPtsOfContours = ends
    fresh.program = ttProgram.Program()
    fresh.program.fromBytecode(b"")
    fresh.recalcBounds(glyf)
    if gvar is None:
        glyf[name] = fresh
        font["hmtx"][name] = (round(advances[0]) if advances else font["hmtx"][name][0], round(fresh.xMin))
        return
    phantoms = {tuple(t.axes["wght"]): t.coordinates[-4:] for t in gvar.variations[name]}
    glyf[name] = fresh
    if advances:
        font["hmtx"][name] = (round(advances[0]), round(fresh.xMin))
        phantoms = {key: [None, (round(adv - advances[0]), 0), None, None]
                    for key, adv in (((-1.0, -1.0, 0.0), advances[1]), ((0.0, 1.0, 1.0), advances[2]))}
    gvar.variations[name] = [
        TupleVariation({"wght": key}, [(round(x - x0), round(y - y0)) for (x, y, _), (x0, y0, _) in zip(rowset, rows[0])]
                       + list(phantoms[key]))
        for key, rowset in (((-1.0, -1.0, 0.0), rows[1]), ((0.0, 1.0, 1.0), rows[2]))]


def split_masters(font):
    if "fvar" not in font:
        return [font, font]  # a static font is its own thin and heavy master
    axes = {a.axisTag: a for a in font["fvar"].axes}
    pins = {tag: a.defaultValue for tag, a in axes.items()}
    return [instantiateVariableFont(font, {**pins, "wght": axes["wght"].minValue if k == 0 else axes["wght"].maxValue},
                                    inplace=False) for k in (0, 1)]


def repair(font):
    """Renumber the outline points of glyphs whose masters disagree. Returns the names it changed."""
    if "gvar" not in font or "wght" not in {a.axisTag for a in font["fvar"].axes}:
        return []
    thin, heavy = split_masters(font)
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
        put(font, name, new)
        fixed.append(name)
    return fixed


TAILED = ("l", "lacute", "lcaron", "ldot", "ldot.latn_CAT")  # an l with a plain bar is too much like I and 1


def is_bar(rows, height):
    """A four-point contour standing on the baseline: the base's plain l."""
    ys = sorted(p[1] for p in rows)
    return len(rows) == 4 and all(p[2] for p in rows) and ys[1] < 3 and ys[2] > height - 8


def tailed(rows):
    """The l's bar with its foot turned into a tail running to the right, drawn in one master.
    rows: (bottom-left, top-left, top-right, bottom-right). Returns the new contour, where the tail ends on the baseline and where the bar's right edge was there."""
    (x0, _, _), (xt, top, _), (x1t, _, _), (x1, _, _) = rows
    width = x1 - x0
    lean = (xt - x0) / top                      # an italic bar leans: x grows by this much per unit of height
    thick = 0.93 * width                        # the same as the letters' own horizontal strokes
    inner = 0.45 * width                        # radius on the inside of the turn
    outer = inner + width
    end = x1 + inner + 0.2 * width              # where the tail stops, measured on the baseline
    at = lambda x, y: (x + lean * y, y)         # a point of the upright drawing, leaned
    pts = [(xt, top, 1), (x1t, top, 1),
           (*at(x1, thick + inner), 1), (*at(x1, thick), 0), (*at(x1 + inner, thick), 1),
           (*at(end, thick), 1), (*at(end, 0), 1),
           (*at(x0 + outer, 0), 1), (*at(x0, 0), 0), (*at(x0, outer), 1)]
    return pts, end, x1


TAIL_THICK = 0.93   # the tail's thickness, as a share of the stem's width: the same as the letters' horizontal strokes
TAIL_INNER = 0.6    # radius on the inside of the turn, in stem widths
TAIL_REACH = 0.9    # how far the tail runs on past the end of the turn, in stem widths


MERGED_L = ("lslash",)  # drawn on the base mono's l, but merged with a stroke into one outline


def foot_run(rows):
    """Where the base l's symmetric foot starts in this contour: six corner points, in this order, going round the foot
    (stem's right side, foot's right end, its bottom, its left end, stem's left side). None if the contour has no foot."""
    n = len(rows)
    for i in range(n):
        a, b, c, d, e, f = (rows[(i + k) % n] for k in range(6))
        if (all(p[2] for p in (a, b, c, d, e, f)) and a[1] == b[1] == e[1] == f[1] > 0
                and c[1] == d[1] == 0 and b[0] == c[0] and d[0] == e[0] and e[0] < f[0] < a[0] < b[0]):
            return i
    return None


def is_plain_l(rows, plain):
    """Whether this contour is the base's l: ten points, the serif's top at the same height and the foot where the
    base's l has it. Glyphs that make room for a mark (ŀ) draw it narrower or moved sideways, so only the shape counts."""
    return len(rows) == len(plain) and rows[3][1] == plain[3][1] and rows[0][1] == plain[0][1] and foot_run(rows) == 4


def with_tail(rows, at):
    """The contour with its foot (six points from `at`) replaced by a tail that turns to the right."""
    n = len(rows)
    x1, x0 = rows[at][0], rows[(at + 5) % n][0]
    width = x1 - x0
    thick, inner = round(TAIL_THICK * width), round(TAIL_INNER * width)
    outer, end = inner + width, x1 + inner + round(TAIL_REACH * width)
    run = [(x1, thick + inner, 1), (x1, thick, 0), (x1 + inner, thick, 1), (end, thick, 1), (end, 0, 1),
           (x0 + outer, 0, 1), (x0, 0, 0), (x0, outer, 1)]
    if at + 6 <= n:
        return rows[:at] + run + rows[at + 6:]
    return rows[at + 6 - n:at] + run  # the foot runs past the contour's start point: the rest of the outline, then the tail


def tail_mono(font):
    """Mono's l has the base's serif at the top left and a symmetric foot bar. Replace the foot with a tail that turns
    to the right, so a tall l with a serif and a foot cannot be read as a capital I, whose slabs are the same. Every
    glyph drawn on that l (ĺ ľ ŀ ļ ł ḷ ...) gets the same tail: those that carry the l's contour (even drawn narrower or moved sideways), and the
    merged ones named in MERGED_L. The foot keeps its place on the baseline and no advance changes (every glyph
    shares one cell). Returns the names it changed; nothing for a font that is not static Mono."""
    glyf = font["glyf"]
    if "fvar" in font or "l" not in glyf.keys() or glyf["l"].isComposite():
        return []
    plain = contours(glyf["l"], glyf)[0]
    if foot_run(plain) is None:
        return []
    fixed = []
    for name in glyf.keys():
        if glyf[name].isComposite() or not glyf[name].numberOfContours:
            continue
        rows = contours(glyf[name], glyf)
        changed = False
        for k, c in enumerate(rows):
            at = foot_run(c) if name in MERGED_L or is_plain_l(c, plain) else None
            if at is not None:
                rows[k], changed = with_tail(c, at), True
        if changed:
            put(font, name, [(r, r, r) for r in rows], [font["hmtx"][name][0]] * 3)
            fixed.append(name)
    return fixed


TAILED_LIGATURES = ("f_l", "f_f_l")


def splice_tail(rows_by_contour):
    """The ligature's contours with its last stem's foot turned into the l's tail, or None if no stem is found. The
    stem is the rightmost one standing on the baseline: its four corners are taken as a plain l's bar."""
    out = [list(c) for c in rows_by_contour]
    best = None
    for k, rows in enumerate(out):
        n = len(rows)
        for i in range(n):
            tl, tr, br, bl = rows[i - 2], rows[i - 1], rows[i], rows[(i + 1) % n]
            if not all(p[2] for p in (tl, tr, br, bl)) or abs(br[1]) > 2 or abs(bl[1]) > 2 or bl[0] >= br[0]:
                continue
            if tl[1] < 600 or abs(tl[1] - tr[1]) > 2:  # a full-height stem: a top at the ascender
                continue
            if best is None or br[0] > best[2][0]:
                best = (k, i, br)
    if best is None:
        return None
    k, i, _ = best
    rows, n = out[k], len(out[k])
    tl, tr, br, bl = rows[i - 2], rows[i - 1], rows[i], rows[(i + 1) % n]
    pts, _, _ = tailed((bl, tl, tr, br))
    j = (i + 1) % n
    out[k] = (rows[:i] + pts[2:] + rows[j + 1:]) if j > i else (rows[j + 1:i] + pts[2:])
    return out


def tail(font):
    """Give l a tail so it cannot be mistaken for a capital I or a figure 1. Returns the names it changed."""
    if "gvar" not in font or "wght" not in {a.axisTag for a in font["fvar"].axes}:
        return []
    thin, heavy = split_masters(font)
    glyf = font["glyf"]
    height = max(p[1] for p in contours(glyf["l"], glyf)[0])
    drops, fixed = {}, []
    for name in TAILED:
        if name not in glyf.keys() or glyf[name].isComposite():
            continue
        both = [contours(m["glyf"][name], m["glyf"]) for m in (font, thin, heavy)]
        hit = [k for k, c in enumerate(both[0]) if is_bar(c, height)]
        if len(hit) != 1 or any(len(c) != len(both[0]) for c in both):
            continue
        k, new, edges = hit[0], [], []
        for c in zip(*both):
            new.append(c)
        pairs = [tailed(both[m][k]) for m in range(3)]
        new[k] = tuple(p[0] for p in pairs)
        old = [m["hmtx"][name][0] for m in (font, thin, heavy)]
        # Space is measured along the baseline: the next letter leans as this one does, so the top of a leaning bar
        # says nothing about the room beside it. Keep half the old space beyond where the tail now ends.
        advances = [pairs[m][1] + 0.5 * (old[m] - pairs[m][2]) for m in range(3)]
        if name == "l":
            drops = [a - o for a, o in zip(advances, old)]
        else:  # every l-based glyph widens by the l's own change
            advances = [o + d for o, d in zip(old, drops)]
        put(font, name, new, advances)
        fixed.append(name)
    for name in TAILED_LIGATURES:  # the l at the end of a ligature is part of one outline with the f before it
        if name not in glyf.keys() or glyf[name].isComposite() or not drops:
            continue
        both = [contours(m["glyf"][name], m["glyf"]) for m in (font, thin, heavy)]
        spliced = [splice_tail(c) for c in both]
        if any(s is None for s in spliced) or len({tuple(len(c) for c in s) for s in spliced}) != 1:
            continue
        new = [tuple(spliced[m][k] for m in range(3)) for k in range(len(spliced[0]))]
        put(font, name, new, [m["hmtx"][name][0] + d for m, d in zip((font, thin, heavy), drops)])
        fixed.append(name)
    if fixed and "HVAR" in font:
        del font["HVAR"]  # advances now live in gvar's phantom points; the two agree wherever both exist
    return fixed


# glyph, the letter it is made on, and whether the comma stays where the base put it (rather than centred under the
# letter: the tailed l's centre is off its stem)
COMMAS = (("tcommaaccent", "t", False), ("uni021B", "t", False), ("Tcommaaccent", "T", False),
          ("lcommaaccent", "l", True))


def commas(font):
    """The base draws these as one merged outline whose comma runs into the letter at weights between the masters,
    or (ļ) with a comma whose stub reaches up into the letter's foot at Thin and Regular but stops 24 units short of
    it at Black, so the stub crossed the foot's edge at the weights between. Redraw each as the letter plus the
    comma from uni021A (T with comma), moved under the letter. Returns the names."""
    if "gvar" not in font or "uni021A" not in font["glyf"].keys():
        return []
    thin, heavy = split_masters(font)
    sources = (font, thin, heavy)
    fixed = []
    for name, letter, stays in COMMAS:
        if name not in font["glyf"].keys() or font["glyf"][name].isComposite():
            continue
        new = []
        marked = [contours(m["glyf"]["uni021A"], m["glyf"]) for m in sources]
        if any(len(c) != 2 for c in marked):
            continue
        base = [contours(m["glyf"][letter], m["glyf"]) for m in sources]
        centre = lambda rows: (min(p[0] for c in rows for p in c) + max(p[0] for c in rows for p in c)) / 2
        low = lambda rows: min(range(len(rows)), key=lambda j: min(p[1] for p in rows[j]))  # the comma hangs below the baseline
        mark = [low(marked[k]) for k in range(3)]
        if len(set(mark)) != 1:
            continue
        bar = [[c for j, c in enumerate(marked[k]) if j != mark[k]] for k in range(3)]  # the T it hangs from
        shift = [centre(base[k]) - centre(bar[k]) for k in range(3)]
        if stays:  # line the new comma's lower part up with the old one's, below the stub
            old = [contours(m["glyf"][name], m["glyf"]) for m in sources]
            body = lambda rows: [[p for c in rows for p in c if p[1] < 0.4 * min(q[1] for c in rows for q in c)]]
            shift = [centre(body([old[k][low(old[k])]])) - centre(body([marked[k][mark[k]]])) for k in range(3)]
        comma = [[(x + shift[k], y, on) for x, y, on in marked[k][mark[k]]] for k in range(3)]
        new = [tuple(base[k][j] for k in range(3)) for j in range(len(base[0]))] + [tuple(comma[k] for k in range(3))]
        put(font, name, new)
        fixed.append(name)
    return fixed


def knee(rows):
    """In one contour of an italic letter, the stem whose outer edge comes down on the slant and then turns upright
    just above the baseline (the base's a, d and u do this). Returns (last point on the slant, baseline corner)."""
    n = len(rows)
    for k in range(n):
        (x0, y0, on0), (x1, y1, on1) = rows[k], rows[(k + 1) % n]
        if not (on0 and on1) or y0 - y1 < 150 or not 20 < y1 < 250 or not 0.12 < (x0 - x1) / (y0 - y1) < 0.3:
            continue
        for step in range(2, 13):  # follow on down to the corner on the baseline
            x, y, on = rows[(k + step) % n]
            if on and y <= 0.5:
                slope = (x0 - x1) / (y0 - y1)
                past = max(rows[(k + j) % n][0] - (x1 - slope * (y1 - rows[(k + j) % n][1])) for j in range(2, step + 1))
                return ((k + 1) % n, (k + step) % n) if past > 4 else None
    return None


def stems(font):
    """Keep an italic stem's outer edge on its slant all the way to the baseline. The base turns the a, d and u stems
    upright for their last stretch, so the foot sticks out past the slant line: a bulge on the stem's right edge
    that grows with weight. Returns the names it changed."""
    if "gvar" not in font or not font["post"].italicAngle:
        return []
    thin, heavy = split_masters(font)
    masters = (font, thin, heavy)
    changed = []
    for name in ("a", "d", "u"):
        rows = [contours(m["glyf"][name], m["glyf"]) for m in masters]
        hit = False
        for c, contour in enumerate(rows[0]):
            found = knee(contour)
            if not found:
                continue
            end, corner = found
            n = len(contour)
            for k in range(3):
                pts = rows[k][c]
                prev = pts[(end - 1) % n]
                x1, y1, _ = pts[end]
                slope = (prev[0] - x1) / (prev[1] - y1)
                j = (end + 1) % n
                while True:
                    x, y, on = pts[j]
                    pts[j] = (x1 - slope * (y1 - y), y, on)
                    if j == corner:
                        break
                    j = (j + 1) % n
            hit = True
        if hit:
            put(font, name, [tuple(rows[k][c] for k in range(3)) for c in range(len(rows[0]))])
            changed.append(name)
    return changed


def meet(p0, p1, q0, q1):
    """Where the line through p0 and p1 meets the line through q0 and q1, or None if they run parallel."""
    d, e = (p1[0] - p0[0], p1[1] - p0[1]), (q1[0] - q0[0], q1[1] - q0[1])
    cross = d[0] * e[1] - d[1] * e[0]
    if abs(cross) < 1e-9:
        return None
    t = ((q0[0] - p0[0]) * e[1] - (q0[1] - p0[1]) * e[0]) / cross
    return p0[0] + d[0] * t, p0[1] + d[1] * t


SLIDE_RUN = 8.0  # units: in Regular, a run of points round a corner shorter than this is one corner however drawn
SLIDE_NEAR = 15.0  # units: Regular's corner lies this close to one of the run's points, or the run is some other
SLIDE_KEEP = 3.0   # units: a point further than this short of the corner is still on the edge running in
THREES = ("three.numr", "three.dnom", "three.numr.ss08", "three.dnom.ss08", "uni00B3", "uni2083", "threesuperior",
          "threeinferior", "threequarters", "threequarters.ss08")
# glyph, two points on the edge running into a corner, two on the edge leaving it, and the points drawn round it;
# point numbers count through the whole glyph, every contour
SLID = (("cedilla", (2, 3), (6, 7), range(3, 7)), ("u", (7, 8), (13, 14), range(9, 14)),
        *((name, (22, 23), (28, 29), range(23, 29)) for name in ("a.ordn", "a.ordn.ss08", "ordfeminine",
                                                                  "ordfeminine.ss08")),
        *((name, (5, 6), (9, 10), range(6, 10)) for name in THREES))
# glyph, the points to redraw, and the points giving the box they are fitted to: its left, right, bottom and top
REFIT = tuple((name, (*range(37, 42), *range(12, 18)), 18, 36, None, 18) for name in ("d.ordn", "d.ordn.ss08"))


def points(font, thin, heavy, name):
    """The glyph's points in Regular, Thin and Black, numbered through every contour, and its contours' sizes."""
    rows = [contours(m["glyf"][name], m["glyf"]) for m in (font, thin, heavy)]
    return [[p for c in r for p in c] for r in rows], [len(c) for c in rows[0]]


def store(font, name, pts, sizes):
    """Write points numbered through every contour back as contours."""
    cut = [sum(sizes[:k]) for k in range(len(sizes) + 1)]
    put(font, name, [tuple(pts[m][cut[k]:cut[k + 1]] for m in range(3)) for k in range(len(sizes))])


def slid(font):
    """Some base glyphs turn a corner at a different point in Black (or Thin) than in Regular, so the corner slides
    along the outline between the masters and the outline folds there: the cedilla turns from its stem into its hook
    at point 3 in Regular but at 6 in Black, a nick under ç Ç ş from weight 500 up; italic u turns from its stem
    into its bowl at 13 in Regular but at 10 in Black, a step at weight 668; and the superior 3 crossed itself at
    753, its round under the diagonal running backwards in Black. In such a master the points round the corner are
    redrawn where Regular has them, measured from the corner the two edges make in each master (where the lines
    through them meet), and scaled by how far that corner is from the edge's first point in each (italic ª's stem
    runs 42 units into its bowl at Regular, 33 at Black). Returns the names."""
    if "gvar" not in font:
        return []
    glyf = font["glyf"]
    thin, heavy = split_masters(font)
    fixed = []
    unit = lambda a, b: ((b[0] - a[0]) / math.dist(a[:2], b[:2]), (b[1] - a[1]) / math.dist(a[:2], b[:2]))
    for name, into, out, run in SLID:
        if name not in glyf.keys() or glyf[name].isComposite():
            continue
        pts, sizes = points(font, thin, heavy, name)
        if max(*run, *out, *into) >= len(pts[0]):
            continue
        corners = [meet(q[into[0]], q[into[1]], q[out[0]], q[out[1]]) for q in pts]
        reg = pts[0]
        if None in corners or math.dist(reg[run[0]][:2], reg[run[-1]][:2]) < SLIDE_RUN:
            continue
        if min(math.dist(reg[i][:2], corners[0]) for i in run) > SLIDE_NEAR:
            continue  # Regular's edges do not meet at this run: these are not its points
        axes = [(unit(q[into[0]], q[into[1]]), unit(q[out[0]], q[out[1]])) for q in pts]

        def before(k):  # how many of the run's points still lie on the edge running in, short of the corner
            (u, v), c = axes[k], corners[k]
            det = u[0] * v[1] - u[1] * v[0]
            return sum((((q[0] - c[0]) * v[1] - (q[1] - c[1]) * v[0]) / det) < -SLIDE_KEEP for q in (pts[k][i] for i in run))
        (u, v) = axes[0]
        det = u[0] * v[1] - u[1] * v[0]
        hit = False
        for k in (1, 2):
            if abs(before(k) - before(0)) < 2:
                continue  # this master turns where Regular does
            q = pts[k]
            u2, v2 = axes[k]
            scale = math.dist(q[into[0]][:2], corners[k]) / math.dist(reg[into[0]][:2], corners[0])
            for i in run:
                dx, dy = reg[i][0] - corners[0][0], reg[i][1] - corners[0][1]
                a, b = (dx * v[1] - dy * v[0]) / det, (u[0] * dy - u[1] * dx) / det  # reg[i] = corner + a u + b v
                a, b = a * scale, b * scale
                q[i] = (corners[k][0] + a * u2[0] + b * v2[0], corners[k][1] + a * u2[1] + b * v2[1], q[i][2])
            hit = True
        if hit:
            store(font, name, pts, sizes)
            fixed.append(name)
    return fixed + refit(font, thin, heavy)


def refit(font, thin, heavy):
    """Where Black lays out a whole stem foot differently from Regular (superior d's foot in Black puts its corners
    three points along from Regular's, so both corners slide between the masters), Black's points there are redrawn
    as Regular's, stretched to the box Black's own stem and crotch give: x from the left and right points' x, y from
    the bottom (the run's lowest point when None) to the top point's y. Only where Black's lower left corner is not
    Regular's point. Returns the names."""
    glyf, fixed = font["glyf"], []
    for name, run, left, right, bottom, top in REFIT:
        if name not in glyf.keys() or glyf[name].isComposite():
            continue
        pts, sizes = points(font, thin, heavy, name)
        if max(*run, left, right, top) >= len(pts[0]):
            continue
        r, b = pts[0], pts[2]
        low = lambda q: min(q[i][1] for i in run) if bottom is None else q[bottom][1]
        lowest = lambda q: min(run, key=lambda i: (round(q[i][1]), q[i][0]))
        if lowest(r) == lowest(b):
            continue
        (l0, r0, b0, t0), (l1, r1, b1, t1) = [(q[left][0], q[right][0], low(q), q[top][1]) for q in (r, b)]
        for i in run:
            b[i] = (l1 + (r[i][0] - l0) * (r1 - l1) / (r0 - l0), b1 + (r[i][1] - b0) * (t1 - b1) / (t0 - b0), b[i][2])
        store(font, name, pts, sizes)
        fixed.append(name)
    return fixed


def numeral_box(rows):
    """A Roman numeral one's baseline-left corner, slab top, cap height and stem width: (left, slab, top, stem)."""
    ys = sorted({p[1] for p in rows})
    slab = ys[1]
    xs = sorted(p[0] for p in rows if p[1] == slab)  # the slab's two ends and the stem's two corners
    return min(p[0] for p in rows if p[1] == ys[0]), slab, ys[-1], xs[2] - xs[1]


def numeral_m(font):
    """Redraw the Roman numeral one thousand, Ⅿ, and its short form. The base traced three of them as one polygon of
    some 400 points, whose Black master turns at other corners than Regular, so the stems bowed and stepped from
    weight 600 up (160 of scripts/verify.py's failures). Only the italic short form is drawn cleanly, in 25 points,
    and only in Thin and Regular: its Black is numbered from another corner and folds. So every Ⅿ is drawn from that
    Thin and Regular. Black goes on past Regular as far again as the numeral one, Ⅰ, thickens beyond it: Ⅰ's stem and
    slab grow 2.4 and 2.2 times as much from Regular to Black as from Thin to Regular. The full-height form lifts the
    top half to Ⅰ's height, and the upright forms take the slant out; each stands where Ⅰ of its kind stands.
    Returns the names."""
    if "gvar" not in font or "uni216F.ss08" not in font["glyf"].keys():
        return []
    src = font if font["post"].italicAngle else TTFont(ITALIC)
    if "uni216F.ss08" not in src["glyf"].keys() or src["glyf"]["uni216F.ss08"].numberOfContours != 1:
        return []
    s_thin, s_heavy = split_masters(src)
    s_masters = (src, s_thin, s_heavy)
    t_thin, t_heavy = split_masters(font)
    t_masters = (font, t_thin, t_heavy)
    one = [numeral_box(contours(m["glyf"]["uni2160.ss08"], m["glyf"])[0]) for m in s_masters]
    grow = ((one[2][3] - one[0][3]) / (one[0][3] - one[1][3]), (one[2][1] - one[0][1]) / (one[0][1] - one[1][1]))
    reg, thin = (contours(m["glyf"]["uni216F.ss08"], m["glyf"])[0] for m in s_masters[:2])
    heavy = [(x + (x - tx) * grow[0], y + (y - ty) * grow[1], on) for (x, y, on), (tx, ty, _) in zip(reg, thin)]
    adv = [m["hmtx"]["uni216F.ss08"][0] for m in s_masters[:2]]
    drawn = (reg, thin, heavy)
    advances = (adv[0], adv[1], adv[0] + (adv[0] - adv[1]) * grow[0])
    slant = (math.tan(math.radians(-src["post"].italicAngle)), math.tan(math.radians(-font["post"].italicAngle)))
    fixed = []
    for name, ref in (("uni216F.ss08", "uni2160.ss08"), ("uni216F", "uni2160")):
        if name not in font["glyf"].keys() or ref not in font["glyf"].keys():
            continue
        rows, widths = [], []
        for k in range(3):
            have = numeral_box(contours(s_masters[k]["glyf"]["uni2160.ss08"], s_masters[k]["glyf"])[0])
            want = numeral_box(contours(t_masters[k]["glyf"][ref], t_masters[k]["glyf"])[0])
            lift = want[2] - have[2]
            new = []
            for x, y, on in drawn[k]:
                up = y + lift if y > have[2] / 2 else y
                new.append((round(x - y * slant[0] + up * slant[1] + want[0] - have[0]), round(up), on))
            rows.append(new)
            widths.append(advances[k] + t_masters[k]["hmtx"][ref][0] - s_masters[k]["hmtx"]["uni2160.ss08"][0])
        put(font, name, [tuple(rows)], advances=tuple(widths))
        fixed.append(name)
    return fixed


# Where a master numbers a glyph's corners one point along from Regular. Each entry is: italic font or upright, the
# glyph, its point count, the master to redraw (1 Thin, 2 Black), and the points to redraw in it, each taken from that
# master's own point j, or (j, k, t) for the point t of the way from its point j to its point k, or (j, k) for the
# point NOTCH units from j towards k. Point numbers count through the whole glyph, every contour.
NOTCH = 2.5  # units: how far a notch that this master closes still opens, so none of its edges is empty
RENUMBERED = (
    # the bar's lower corners: Regular steps up from each stem into the bar, Black runs the stems flush into it
    (False, "ampersand.ss04", 57, 2, {0: (0, 56), 1: 0, 2: 1, 3: 2, 4: 4, 5: 6, 6: 7, 7: (7, 8)}),
    # the notch where the leg leaves the lower counter
    (False, "ampersand", 67, 2, {45: (45, 44), 46: 45}),
    # the notch where the upper loop meets the leg, and the leg's crotch with the arm
    (True, "ampersand", 69, 2, {0: (0, 35), 1: 0, 2: 1}),
    # the top bar's lower right corner, and the short flat where the diagonal leaves it
    (True, "three.tf", 41, 2, {38: 39, 39: 40, 40: 0, 0: (0, 1)}),
    # the base's left end, the crossbar's left end, and its right half's two corners at the stem
    (True, "sterling.tf", 61, 2, {4: (3, 4, 0.5), 5: 4, 6: 5, 14: (13, 14, 0.5), 15: 14, 16: 15, 17: 16,
                                  45: 46, 46: (46, 47, 0.5), 49: (48, 49, 0.5), 50: 49}),
    # the base's left end
    *((True, name, 38, 2, {37: (36, 37, 0.5), 0: 37}) for name in ("two.ss08", "two.tf.ss08")),
)


def renumbered(font):
    """Some base glyphs turn a corner at a different point in Black than in Regular, one point along: Regular steps
    from a stroke into a bar through a short notch, where Black runs flush and spends that point as a spare one
    partway along the next edge. Every weight between then folds the corner across: Sans's ss04 ampersand's bar turns
    into a chevron at weight 700, the italic tabular 3 loses the corner of its top bar, and the italic tabular £ is
    notched at the base and the crossbar. In Black those points are redrawn where Regular has them: the corner on its
    own number, the spare point back on its edge where Regular has one (halfway, as Regular), and a notch that Black
    closes a few units deep, opening the way Regular's does: the stroke's end steps back along its own handle, so a
    stroke Regular runs smooth into its notch stays smooth (a notch opened sideways had its stroke's handle turned
    to match it later, a bulge on the stem under Sans's ss04 bar). Returns the names."""
    if "gvar" not in font:
        return []
    glyf, italic = font["glyf"], bool(font["post"].italicAngle)
    thin_heavy = None
    fixed = []
    for slanted, name, count, k, redraw in RENUMBERED:
        if slanted != italic or name not in glyf.keys() or glyf[name].isComposite():
            continue
        if thin_heavy is None:
            thin_heavy = split_masters(font)
        pts, sizes = points(font, *thin_heavy, name)
        if len(pts[0]) != count:
            continue
        old = list(pts[k])
        for i, src in redraw.items():
            if isinstance(src, int):
                x, y = old[src][:2]
            else:
                (x0, y0, _), (x1, y1, _) = old[src[0]], old[src[1]]
                t = src[2] if len(src) == 3 else NOTCH / math.dist((x0, y0), (x1, y1))
                x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            pts[k][i] = (round(x), round(y), old[i][2])
        store(font, name, pts, sizes)
        fixed.append(name)
    return fixed


def prepare(font):
    """Everything a base font needs before any drawing is done on it. Returns the names it changed."""
    return (repair(font) + tail(font) + tail_mono(font) + commas(font) + slid(font) + stems(font) + numeral_m(font)
            + renumbered(font))
