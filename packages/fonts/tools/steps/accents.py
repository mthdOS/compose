"""Put every accented letter's body back in step with its plain letter.

The base font draws each accented letter (é ñ ü ç ...) as a copy of the plain letter's outline with the accent beside
it, not as a reference to it. Everything drawn on the plain letters (serifs, thinner horizontals, tilted stress, open
mouths, faired curves) therefore never reached the accented ones: Serif's é had no serifs and Sans's é still had the
old closed eye. This pass finds, in the base font, which contours of each accented glyph are the plain letter's, and
swaps them for the plain letter as it is now, moved by however far the letter's body moved. The accent contours stay
as they are. Advance widths follow the plain letter.

Run after fair.py and before bearings.py (bun run build does all of them). Rewrites all three families in place.
"""
import sys
import unicodedata

import numpy as np
from fontTools.ttLib import TTFont

from tools.lib.fonts import ROOT, SOURCES, each, font_paths, save
from tools.lib.masters import contours, prepare, put, split_masters

SRC = SOURCES / "base"
BASES = {"ComposeMono": "base-mono.ttf"}  # the others come from base-variable(-italic).ttf
MARK = "Accents matched."
SAME = 1.0  # units: two contours are the same drawing when no point differs by more than this


def same(a, b):
    return len(a) == len(b) and all(abs(p[0] - q[0]) <= SAME and abs(p[1] - q[1]) <= SAME and p[2] == q[2]
                                    for p, q in zip(a, b))


def centre(rows):
    xs = [p[0] for p in rows]
    return (min(xs) + max(xs)) / 2


def bounds(rows):
    xs, ys = [p[0] for c in rows for p in c], [p[1] for c in rows for p in c]
    return min(xs), max(xs), min(ys), max(ys)


def bodies(plain, accented, letter):
    """Which contours of the accented letter are the plain letter's, and which are marks, when the base redrew the body
    (its outline has other points than the plain letter's) but kept the marks apart. A mark is a contour wholly above
    the plain letter or wholly below the baseline. Returns (body, marks) as lists of contour numbers, or None."""
    # Only i and j lose a dot. An enclosed contour above 300 can be a counter, as in R.
    stem = [c for c in plain if letter not in "ij" or min(p[1] for p in c) < 300]
    top = max(p[1] for c in stem for p in c)
    marks = [j for j, c in enumerate(accented)
             if min(p[1] for p in c) >= top - 2 or max(p[1] for p in c) < -20]
    body = [j for j in range(len(accented)) if j not in marks]
    if not marks or not body:
        return None
    x0, x1, y0, y1 = bounds([accented[j] for j in body])
    p0, p1, q0, q1 = bounds(stem)
    if max(abs(x0 - p0), abs(x1 - p1), abs(y0 - q0), abs(y1 - q1)) > SAME * 15:
        return None
    return body, marks, [plain.index(c) for c in stem]


def seat(mark, merged):
    """Where a below-the-baseline mark (cedilla, ogonek) sits in a letter that already has it merged into its
    outline: the sideways shift (dx, dy) that puts the mark's lowest points on that outline."""
    lowest = min(p[1] for c in mark for p in c)
    spots = np.array([(x, y) for c in mark for x, y, _ in c if y <= lowest + 25])
    line = []
    for c in merged:
        for a, b in zip(c, c[1:] + c[:1]):
            for t in np.linspace(0, 1, max(2, int(np.hypot(b[0] - a[0], b[1] - a[1]) / 3))):
                line.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    line = np.array(line)
    dy = min(p[1] for c in merged for p in c) - lowest
    # start from the mark's foot under the merged outline's: a mark glyph may be drawn anywhere (Mono's sit left of
    # the origin, as combining marks do)
    below = [p[0] for c in merged for p in c if p[1] < 0]
    guess = round(((min(below) + max(below)) / 2 - (spots[:, 0].min() + spots[:, 0].max()) / 2) / 2) * 2
    best = None
    for dx in np.arange(guess - 300, guess + 301, 2.0):
        moved = spots + (dx, dy)
        cost = np.sqrt(((moved[:, None] - line[None]) ** 2).sum(-1)).min(axis=1).sum()
        if best is None or cost < best[0]:
            best = (cost, dx)
    return best[1], dy


OGONEK = 0x328
HIDE = 15          # units: how far beside the letter's feet an ogonek's top is still meant to hide in it
HIDDEN = 2         # units: and how far inside it goes
TOP_BAND = 6       # units: how far below a cedilla's top its points still count as its top
OVERHANG = 4       # units: how far an ogonek fitted to a stem foot reaches past the foot's outer corner
CLEAR = 6          # units: how far inside the ogonek a corner of the letter it runs past goes
ROUND = 30         # units: the widest corner round an ogonek squares off where it hangs
FIT = 50.0     # units: an ogonek corner this close to a corner of the letter on the baseline is meant to meet it
SPAN = 0.4     # an ogonek is stretched to a stem foot only if that changes its width by less than this share


def crossings(rows):
    """Where a closed contour of (x, y, on) rows crosses the baseline: the x of each crossing."""
    n = len(rows)
    start = next(k for k in range(n) if rows[k][2])
    pts, k = [rows[start][:2]], 1
    while k <= n:
        p, q = rows[(start + k) % n], rows[(start + k + 1) % n]
        if p[2]:
            pts.append(p[:2])
            k += 1
            continue
        end = q[:2] if q[2] else ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
        a = pts[-1]
        pts += [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * p[0] + t * t * end[0],
                 (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * p[1] + t * t * end[1]) for t in np.linspace(0.1, 1, 10)]
        k += 2 if q[2] else 1
    out = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if (y0 > 0) != (y1 > 0) and y0 != y1:
            out.append(x0 + (x1 - x0) * (0 - y0) / (y1 - y0))
    return out


def join(mark, body):
    """An ogonek fitted to the letter it hangs from: its corner on the baseline moved onto the letter's nearest corner
    there and, where the letter stands on a stem foot about as wide as the ogonek's top, the ogonek stretched
    sideways to cover that foot, so the stem's edges run straight into the ogonek's at every weight. The base placed
    the ogonek against its own letters, whose feet the serifs, stress and weights since have moved: Serif Italic ų's
    ogonek stood 15 units right of its stem, a spur at every weight, and Į's stem outgrew its ogonek at Black.
    mark: [(x, y, on)] for each contour of the ogonek; body: the same for the letter. Returns the ogonek."""
    corners = sorted({p[0] for c in body for p in c if p[2] and abs(p[1]) <= 1})
    tips = [p[0] for c in mark for p in c if p[2] and abs(p[1]) <= 1]
    if len(tips) != 1:
        return mark
    if not corners:  # a round letter (ę): no corner to hang from, but the ogonek's top still hides in the bowl
        polys = [flatten(c) for c in body]
        out = [list(c) for c in mark]
        for c in out:
            for k, (x, y, on) in enumerate(c):
                if on and y >= -0.5 and not inside(polys, x, y):
                    for d in range(1, 2 * HIDE + 1):
                        step = next((s for s in (-1, 1) if inside(polys, x + s * d, y)
                                     and inside(polys, x + s * (d - HIDDEN), y)), None)
                        if step:
                            c[k] = (x + step * d, y, on)
                            break
        return out
    tip = tips[0]
    right = min(corners, key=lambda x: abs(x - tip))
    if abs(right - tip) > FIT:
        return mark
    # a corner the letter rounds off: the round bulged past the ogonek's corner, a lip where the two met at every
    # weight (Sans Ą, Serif Italic ę). The ogonek takes the sharp corner the round was cut from, and the letter's
    # corner goes square again there: its point on the baseline moves onto the round's handle.
    for c in body:
        n = len(c)
        for i, (x, y, on) in enumerate(c):
            if not on or abs(y) > 1 or x != right:
                continue
            for h, far in ((c[i - 1], c[i - 2]), (c[(i + 1) % n], c[(i + 2) % n])):
                if not h[2] and abs(h[1]) <= 1 and far[2] and far[1] > 1 and abs(h[0] - x) <= ROUND:
                    c[i] = (h[0], h[1], 1)
                    right = h[0]
                    break
            else:
                continue
            break
    scale = 1.0
    left_edge = [x for c in mark for x in crossings(c) if x < tip - 1]
    if left_edge:
        width = tip - min(left_edge)
        feet = [x for x in corners if x < right and abs((right - x) / width - 1) < SPAN]
        if feet:  # OVERHANG past the foot, so its corner stays inside the ogonek between the masters as well (Sans
            # Italic ų's curve met the stem's corner exactly at every master and passed half a unit inside it at 767)
            scale = (right - max(feet) + OVERHANG) / width
    # the corner itself goes exactly onto the baseline (ą's stood a unit under it, so the stem's corner showed)
    out = [[(right + (x - tip) * scale, 0 if on and abs(y) <= 1 and abs(x - tip) < 0.5 else y, on) for x, y, on in c]
           for c in mark]
    # the ogonek's top, above the baseline, hides in the letter: where it stands out beside the stem (Sans and Serif
    # Italic ą's at Thin, a 6-unit spur left of the foot) it moves across, toward the corner it hangs from
    polys = [flatten(c) for c in body]
    low = min(corners)
    for c in out:
        for k, (x, y, on) in enumerate(c):
            if not on or y <= 0.5 or x < low - HIDE or inside(polys, x, y):
                continue
            step = 1 if right > x else -1
            for d in range(1, int(abs(right - x)) + 1):
                if inside(polys, x + step * (d - HIDDEN), y) and inside(polys, x + step * d, y):
                    c[k] = (x + step * d, y, on)
                    break
    # and the letter's other corners on the baseline that the ogonek's curve runs past go well inside it: Sans
    # Italic ų's curve crossed the baseline at the stem's left corner, 3 to 5 units clear of it at the masters but
    # half a unit outside it at weight 767, a step there. Not where the ogonek was fitted to a foot, which it meets.
    if scale == 1.0:
        hook = [flatten(c) for c in out]
        for c in body:
            for i, (x, y, on) in enumerate(c):
                if not on or abs(y) > 1 or not low - HIDE <= x < right - 0.5:
                    continue
                if not inside(hook, x + 2 * CLEAR, 0.5) or inside(hook, x - CLEAR, 0.5):
                    continue  # no ogonek beside it, or already well inside
                for d in range(1, 2 * CLEAR + 1):
                    if inside(hook, x + d - CLEAR, 0.5) and inside(hook, x + d, 0.5):
                        c[i] = (x + d, y, on)
                        break
    return out


def lift(mark, body):
    """A cedilla's top tucked up into the letter it hangs from. The base sat Mono ş's cedilla just under the s's
    curve, which rises to the right there, and the cedilla's rounded top corner showed below it as a nick. Points
    within TOP_BAND of the cedilla's top that are outside the letter, but within HIDE under it, move straight up
    until they are HIDDEN inside. mark and body: [(x, y, on)] for each contour. Returns the cedilla."""
    polys = [flatten(c) for c in body]
    top = max(y for c in mark for _, y, _ in c)
    out = []
    for c in mark:
        row = list(c)
        for k, (x, y, on) in enumerate(row):
            if y < top - TOP_BAND or inside(polys, x, y):
                continue
            for d in range(1, HIDE + 1):
                if inside(polys, x, y + d - HIDDEN) and inside(polys, x, y + d):
                    row[k] = (x, y + d, on)
                    break
        out.append(row)
    return out


def flatten(rows):
    """A contour of (x, y, on) rows as a polygon, each quadratic curve cut into eight straight pieces."""
    n = len(rows)
    start = next((i for i in range(n) if rows[i][2]), None)
    if start is None:
        return [(x, y) for x, y, _ in rows]
    ring = rows[start:] + rows[:start]
    out, i = [], 0
    while i < n:
        x, y, on = ring[i]
        if on:
            out.append((x, y))
            i += 1
            continue
        a, q = out[-1], ring[(i + 1) % n]
        b = q[:2] if q[2] else ((x + q[0]) / 2, (y + q[1]) / 2)
        out += [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * x + t * t * b[0],
                 (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * y + t * t * b[1]) for t in (k / 8 for k in range(1, 9))]
        i += 2 if q[2] else 1
    return out


BUTT = 3.0   # units: a slash end this close to the letter's outline butts against it
TUCK = 0.5   # share of the way into the stem a butting slash end is pushed


def inside(polys, x, y):
    """Whether (x, y) is inside the outline drawn by these polygons (even-odd)."""
    hit = False
    for poly in polys:
        for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
            if (y0 > y) != (y1 > y) and x < x0 + (x1 - x0) * (y - y0) / (y1 - y0):
                hit = not hit
    return hit


def tuck_ends(left, right, polys):
    """A slash end that stops against the letter's edge, pushed into the stroke: an end that only meets the edge
    stands a sliver proud of it at some weights and short of it at others (Sans Italic ł's bar met its stem's right
    edge). Each end moves along the slash, into the stroke, TUCK of the way across it."""
    ends = [left, right]
    mid = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in ends]
    way = (mid[0][0] - mid[1][0], mid[0][1] - mid[1][1])
    length = (way[0] ** 2 + way[1] ** 2) ** 0.5
    if not length:
        return left, right
    way = (way[0] / length, way[1] / length)
    out = []
    for end, sign in ((left, 1), (right, -1)):
        d = (way[0] * sign, way[1] * sign)  # outward from the slash, past this end
        cx, cy = (end[0][0] + end[1][0]) / 2, (end[0][1] + end[1][1]) / 2
        if not inside(polys, cx + d[0] * BUTT, cy + d[1] * BUTT):
            out.append(end)
            continue
        across = 0.0
        while across < 400 and inside(polys, cx + d[0] * (across + 1), cy + d[1] * (across + 1)):
            across += 1
        push = across * TUCK
        out.append([(x + d[0] * push, y + d[1] * push, *rest) for x, y, *rest in end])
    return out[0], out[1]


SLASHED = ((0x142, "l"), (0x141, "L"))  # ł and Ł: the base merges a short slash into the letter's bar
MARKS = {0x327: 0xB8, 0x328: 0x2DB}  # combining cedilla and ogonek -> the spacing mark glyph


def rebuild(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already matched: rebuild it first (bun run build)")
    family = path.parent.parent.name
    original = TTFont(SRC / BASES.get(family, "base-variable-italic.ttf" if "Italic" in path.stem
                                        else "base-variable.ttf"))
    prepare(original)  # the same corrections the family was built from, so the plain letters' old outlines line up
    before = (original, *split_masters(original))
    now = (font, *split_masters(font))
    cmap, glyf = font.getBestCmap(), font["glyf"]
    changed = []
    for cp, accented in sorted(cmap.items()):
        parts = unicodedata.normalize("NFD", chr(cp))
        if len(parts) < 2 or not parts[0].isalpha() or ord(parts[0]) > 127 or ord(parts[0]) not in cmap:
            continue
        plain = cmap[ord(parts[0])]
        if glyf[accented].isComposite() or glyf[plain].isComposite() or not glyf[accented].numberOfContours:
            continue
        if accented not in original["glyf"].keys() or ("gvar" in font and accented not in font["gvar"].variations):
            continue
        old_plain = [contours(m["glyf"][plain], m["glyf"]) for m in before]
        old_accented = [contours(m["glyf"][accented], m["glyf"]) for m in before]
        if cp == 0x00C5 and family == "ComposeSerif":
            # The original ring and A share an outline. Place a separate ring over the new A,
            # preserving the original ring's centre relative to the apex in each master.
            drawings = []
            for m, original_a, original_ring in zip(now, old_plain, old_accented):
                current = contours(m["glyf"][plain], m["glyf"])
                ring = contours(m["glyf"][cmap[0x02DA]], m["glyf"])
                hole = max(original_ring, key=lambda c: min(y for _, y, _ in c))
                _, _, bottom, top = bounds([hole])
                _, _, low, high = bounds(ring)
                dx = centre(hole) - centre(ring[0]) + centre(current[0]) - centre(original_a[0])
                dy = (bottom + top - low - high) / 2
                drawings.append(current + [[(x + dx, y + dy, on) for x, y, on in c] for c in ring])
            put(font, accented, list(zip(*drawings, strict=True)), [m["hmtx"][plain][0] for m in now], overlap=True)
            changed.append(chr(cp))
            continue
        found = [[j for j, c in enumerate(old_accented[0]) if same(c, b)] for b in old_plain[0]]
        kept = list(range(len(old_plain[0])))  # the plain letter's contours that the accented letter keeps
        merged = False
        if not old_plain[0] or any(len(f) != 1 for f in found):
            split = bodies(old_plain[0], old_accented[0], parts[0])  # the base redrew the body: tell it from the marks by place
            if split:
                _, marks, kept = split
            elif ord(parts[1]) in MARKS and MARKS[ord(parts[1])] in cmap:
                marks, merged = [], True  # the mark is merged into the body's outline
            else:
                continue
        else:
            marks = [j for j in range(len(old_accented[0])) if j not in {f[0] for f in found}]
        cur_plain = [contours(m["glyf"][plain], m["glyf"]) for m in now]
        cur_accented = [contours(m["glyf"][accented], m["glyf"]) for m in now]
        if len(cur_plain[0]) < len(old_plain[0]) or (not merged and len(cur_accented[0]) != len(old_accented[0])):
            continue
        # contours the plain letter gained since the base (Serif's serifs) come along too: without them every
        # accented Serif letter whose body this pass replaced (ń Í É Ą ...) stood on bare sans stems
        gained = list(range(len(old_plain[0]), len(cur_plain[0])))
        new = [tuple(cur_plain[k][i] for k in range(3)) for i in list(kept) + gained]
        body = new[:len(kept)]  # the letter's own strokes, without the serifs drawn over them
        shift = [centre(cur_plain[k][0]) - centre(old_plain[k][0]) for k in range(3)]  # the body moved this far sideways
        for j in marks:
            new.append(tuple([(x + shift[k], y, on) for x, y, on in cur_accented[k][j]] for k in range(3)))
        if merged:
            mark = cmap[MARKS[ord(parts[1])]]
            spot = []
            for k in range(3):
                dx, dy = seat(contours(before[k]["glyf"][mark], before[k]["glyf"]), old_accented[k])
                spot.append([(x + dx + shift[k], y + dy, on) for c in contours(now[k]["glyf"][mark], now[k]["glyf"])
                             for x, y, on in c])
            sizes = [len(c) for c in contours(glyf[mark], glyf)]
            pieces = [[spot[k][sum(sizes[:i]):sum(sizes[:i + 1])] for i in range(len(sizes))] for k in range(3)]
            if ord(parts[1]) == OGONEK:
                pieces = [join(pieces[k], [c[k] for c in body]) for k in range(3)]  # hang from the stem, not a serif
            else:
                pieces = [lift(pieces[k], [c[k] for c in body]) for k in range(3)]
            for i in range(len(sizes)):
                new.append(tuple(pieces[k][i] for k in range(3)))
        put(font, accented, new, [m["hmtx"][plain][0] for m in now], overlap=merged)
        changed.append(chr(cp))
    for cp, letter in SLASHED:
        slashed, plain = cmap.get(cp), cmap[ord(letter)]
        if not slashed or glyf[slashed].isComposite() or slashed not in original["glyf"].keys():
            continue
        old_slashed = [contours(m["glyf"][slashed], m["glyf"]) for m in before]
        old_plain = [contours(m["glyf"][plain], m["glyf"]) for m in before]
        cur_plain = [contours(m["glyf"][plain], m["glyf"]) for m in now]
        if any(len(c) != 1 for c in old_slashed) or any(len(c) != len(old_plain[0]) for c in old_plain[:1]):
            continue
        new, advances = [], []
        static = "gvar" not in font
        if static:  # Mono's slashed letters start elsewhere on the outline: line up the leftmost baseline points
            foot = lambda rows: min(p[0] for c in rows for p in c if p[1] == min(q[1] for d in rows for q in d))
            shifts = [foot(old_slashed[k]) - foot(old_plain[k]) for k in range(3)]
        else:
            shifts = [old_slashed[k][0][0][0] - old_plain[k][0][0][0] for k in range(3)]  # how far the bar sits right of the plain letter's
        for i in range(len(cur_plain[0])):
            new.append(tuple([(x + shifts[k], y, on) for x, y, on in cur_plain[k][i]] for k in range(3)))
        stroke = []
        for k in range(3):
            merged = old_slashed[k][0]
            top = max(p[1] for p in merged)
            edges = {merged[0][0], next(p[0] for p in merged if p[1] == top and p[0] != merged[0][0])}  # the bar's sides
            moved = [(x + shifts[k], y) for c in old_plain[k] for x, y, _ in c]
            if static:  # the stem's sides: every x the plain letter has
                edges = {x for x, _ in moved}
            pts = [p for p in merged if p[0] not in edges
                   and all(abs(p[0] - x) > 2 or abs(p[1] - y) > 2 for x, y in moved)]
            pts = sorted(pts, key=lambda p: p[0])  # what is left is the slash's four corners
            left, right = sorted(pts[:2], key=lambda p: p[1]), sorted(pts[-2:], key=lambda p: p[1])
            left, right = tuck_ends(left, right, [[(x + shifts[k], y) for x, y, on in c if on] for c in cur_plain[k]])
            stroke.append([(left[0][0], left[0][1], 1), (left[1][0], left[1][1], 1),
                           (right[1][0], right[1][1], 1), (right[0][0], right[0][1], 1)])
            # a proportional letter grows to hold its shifted outline; Mono's cell stays as wide as every other glyph's
            advances.append(before[k]["hmtx"][slashed][0] if static
                            else max(before[k]["hmtx"][slashed][0], now[k]["hmtx"][plain][0] + shifts[k]))
        new.append(tuple(stroke))
        put(font, slashed, new, advances, overlap=True)
        changed.append(chr(cp))
    if changed and "HVAR" in font:
        del font["HVAR"]  # advances live in gvar's phantom points
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {len(changed)} accented letters matched to their plain letters")


def main():
    each(rebuild, font_paths())


if __name__ == "__main__":
    main()
