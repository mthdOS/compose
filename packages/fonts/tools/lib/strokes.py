"""Stroke endings, drawn in one master at a time: a curve trimmed and redrawn, an italic's exit stroke, a bar's beak.

Shared by draw-serif.py and aperture.py. A contour is a list of (x, y, on) points in TrueType order: `on` is 1 for a
point on the outline and 0 for a quadratic's control point. Every function returns the same number of points, of the
same kinds, for every master, so the weights between them interpolate.
"""
import math

EXIT_LOW = -10       # units: how far an exit stroke dips under the baseline, as the round letters do
EXIT_REACH = 68      # units: how far it runs out past the stem, plus EXIT_GROW of the stem's width
EXIT_GROW = 0.12
EXIT_RISE = 0.55     # how far its tip rises, as a share of a thin stroke
EXIT_TIP = 0.72      # thickness of its tip, as a share of a thin stroke
BEAK_DROP = 0.72     # how far a beak hangs from its bar, as a share of a stem's width
BEAK_LEAST = 30      # units: ...plus this much, so Thin's beaks can be seen
BEAK_TIP = 0.66      # thickness of a beak's end, as a share of a thin stroke
BEAK_RUN = 1.15      # how far along the bar its bracket runs, as a share of how far it hangs


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def line_x(p, q, y):
    """Where the straight line through p and q is at height y."""
    return p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])


def meet(p, q, r, s):
    """Where the line through p and q meets the line through r and s, or None if they run side by side."""
    ax, ay, bx, by = q[0] - p[0], q[1] - p[1], s[0] - r[0], s[1] - r[1]
    cross = ax * by - ay * bx
    if abs(cross) < 1e-6 * math.hypot(ax, ay) * math.hypot(bx, by):
        return None
    t = ((r[0] - p[0]) * by - (r[1] - p[1]) * bx) / cross
    return p[0] + t * ax, p[1] + t * ay


def quad(a, c, b, t):
    return ((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
            (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1])


def pieces(points):
    """An open run of (x, y, on) points, on-curve at both ends, as quadratics (start, control, end). A straight piece
    gets its middle as its control point."""
    out, start, control = [], points[0][:2], None
    for x, y, on in points[1:]:
        if on:
            out.append((start, control or lerp(start, (x, y), 0.5), (x, y)))
            start, control = (x, y), None
        elif control is None:
            control = (x, y)
        else:
            middle = lerp(control, (x, y), 0.5)
            out.append((start, control, middle))
            start, control = middle, (x, y)
    return out


def trace(run, steps=48):
    """Points along a run of quadratics with the direction of travel at each: [(x, y, angle)]. The angle is unwrapped,
    so it never jumps by a full turn."""
    out, last = [], None
    for k, (a, c, b) in enumerate(run):
        for i in range(0 if k == 0 else 1, steps + 1):
            t = i / steps
            dx = (1 - t) * (c[0] - a[0]) + t * (b[0] - c[0])
            dy = (1 - t) * (c[1] - a[1]) + t * (b[1] - c[1])
            angle = math.atan2(dy, dx)
            if last is not None:
                angle += round((last - angle) / (2 * math.pi)) * 2 * math.pi
            last = angle
            out.append((*quad(a, c, b, t), angle))
    return out


def redraw(run, distance, count):
    """A run of quadratics shortened by `distance` at its end and drawn again as `count` quadratics: the points after
    the start, as (x, y, on). Each piece turns by the same share of the whole, so every master divides its curve
    alike, and each control point sits where the directions at the piece's two ends meet, so no bend shows."""
    path = trace(run)
    walked, last = 0.0, len(path) - 1
    while last > count * 2 and walked < distance:
        walked += math.dist(path[last][:2], path[last - 1][:2])
        last -= 1
    path = path[:last + 1]
    first, turn = path[0][2], path[-1][2] - path[0][2]
    knots = [path[0]]
    for k in range(1, count):
        want = first + turn * k / count
        knots.append(min(path[1:-1], key=lambda p: abs(p[2] - want)))
    knots.append(path[-1])
    out = []
    for a, b in zip(knots, knots[1:]):
        c = meet(a, (a[0] + math.cos(a[2]), a[1] + math.sin(a[2])), b, (b[0] + math.cos(b[2]), b[1] + math.sin(b[2])))
        if c is None or max(math.dist(c, a[:2]), math.dist(c, b[:2])) > 2 * math.dist(a[:2], b[:2]):
            c = lerp(a, b, 0.5)
        out += [(*c, 0), (b[0], b[1], 1)]
    return out


def exit_stroke(right, left, stem, bar, heel=None, highest=999):
    """The end of an italic's last stem: it turns on the baseline and runs out to the right into the next letter.

    `right` and `left` give the x of the stem's edges at a height, so a k's leg gets one as a stem does. `stem` is the
    stem's width across and `bar` a thin stroke's thickness. `heel` is the height where the turn starts on the left
    edge, when a bowl joins there; otherwise it starts no higher than `highest`. Returned in outline order, from the right edge down round
    the tip and back up the left edge. The last two points are the corner under the left edge and the point on it."""
    low = EXIT_LOW
    top = low + bar  # the thinnest place, under the stem's right edge
    turn = top + 40 + 0.28 * stem
    heel = min(highest, low + 12 + 1.25 * stem) if heel is None else heel
    reach = EXIT_REACH + EXIT_GROW * stem
    rise, tip = bar * EXIT_RISE, bar * EXIT_TIP
    x = right(top)
    end = (x + reach, top + rise)
    middle = left(0) + (right(0) - left(0)) * 1.1
    return [(right(turn), turn, 1), (x, top, 0), (x + reach * 0.32, top, 1), (x + reach * 0.7, top, 0), (*end, 1),
            (end[0] + tip * 0.35, end[1] - tip, 1), (x + reach * 0.62, low, 0), (middle, low, 1),
            (left(low), low, 0), (left(heel), heel, 1)]


def tail(right, left, low, stem, bar):
    """The end of a thin stroke that comes down to the left under the line (italic y): it curls to the left, thickening
    toward its tip. `right` and `left` give the x of the stroke's edges at a height, `low` is the lowest point. Returned in
    outline order, from the right edge round the tip and back up the left edge."""
    thick = bar + 0.25 * (stem - bar)
    turn = low + bar + 0.5 * stem + 30
    x = left(low + bar)
    reach = 40 + 0.45 * stem
    end = x - reach
    return [(right(turn), turn, 1), (right(low), low, 0), (x - reach * 0.45, low, 1), (x - reach * 0.8, low, 0),
            (end, low + bar * 0.3, 1), (end + thick * 0.2, low + bar * 0.3 + thick, 1), (x - reach * 0.6, low + bar, 0),
            (x - reach * 0.35, low + bar, 1), (x, low + bar, 0), (left(turn + 8), turn + 8, 1)]


def beak(corner, side, into, bar, hang, slant):
    """The serif on the end of a horizontal bar: it hangs from the bar's inner edge into the letter, as E's and T's do.

    `corner` is where the bar's end meets that inner edge. `side` is 1 when the bar points right and -1 when it points
    left; `into` is 1 when the serif rises from the bar and -1 when it hangs, `hang` how far. The four points returned
    take the corner's place. They run from the serif's outer corner to where its bracket meets the bar."""
    tip = bar * BEAK_TIP
    x, y = corner[:2]
    lean = slant * into * hang
    return [(x + lean, y + into * hang, 1), (x + lean - side * tip, y + into * hang, 1), (x - side * tip, y, 0),
            (x - side * (tip + hang * BEAK_RUN), y, 1)]
