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


COMMAS = (("tcommaaccent", "t"), ("uni021B", "t"), ("Tcommaaccent", "T"))  # glyph, the letter it is made on


def commas(font):
    """The base draws these as one merged outline whose comma runs into the letter at weights between the masters.
    Redraw each as the letter plus the comma from uni021A (T with comma), moved under the letter. Returns the names."""
    if "gvar" not in font or "uni021A" not in font["glyf"].keys():
        return []
    thin, heavy = split_masters(font)
    sources = (font, thin, heavy)
    fixed = []
    for name, letter in COMMAS:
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


def prepare(font):
    """Everything a base font needs before any drawing is done on it. Returns the names it changed."""
    return repair(font) + tail(font) + commas(font) + stems(font)
