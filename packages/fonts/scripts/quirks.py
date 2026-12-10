"""Compose's signature details, drawn in code.

An idea is one rule applied to several letters. Each letter has a function that takes a
Master (one weight's drawing) and returns (paths, width). The same steps run on every
master, so the results always interpolate. To add an idea, write its functions, list them
in IDEAS, and switch it on under "quirks" in sources/design.toml.
"""
import math

from glyphsLib.classes import GSNode, GSPath


class Master:
    """One master's measurements, plus access to its letters."""

    def __init__(self, font, master):
        self.font, self.id = font, master.id
        self.xheight, self.cap = master.xHeight, master.capHeight
        self.slant = math.tan(math.radians(master.italicAngle))
        self.mono = font.upm == 1000
        self.unit = font.upm / 2048  # the sizes below are in the sans's units
        # Thickness of a horizontal stroke.
        n, top, bottom = (self.outline("E")[0].nodes, 1, 0) if self.mono else (self.outline("g")[0].nodes, 23, 30)
        self.bar = n[top].position.y - n[bottom].position.y

    def layer(self, name):
        return self.font.glyphs[name].layers[self.id]

    def outline(self, name):
        """A copy of a letter's paths, with any reused parts drawn in."""
        layer = self.layer(name)
        paths = []
        for c in layer.components:
            paths += placed(self.outline(c.name), c)
        return paths + [p.clone() for p in layer.paths]


def points(path):
    return [(n.position.x, n.position.y, n.type != "offcurve") for n in path.nodes]


def placed(paths, component):
    """Move paths to where a component puts them. Mirrored ones are reversed, or overlaps would cut holes."""
    a, b, c, d = tuple(component.transform)[:4]
    for p in paths:
        p.applyTransform(tuple(component.transform))
    return [make_path(points(p)[::-1]) for p in paths] if a * d < b * c else paths


def make_path(pts):
    """A closed path from (x, y, on-curve) points."""
    path = GSPath()
    path.closed = True
    path.nodes = [GSNode((x, y), "offcurve" if not on else "line" if pts[i - 1][2] else "curve")
                  for i, (x, y, on) in enumerate(pts)]
    return path


# --- Arrow ends: strokes finish in a soft point, like a roof. Feet stay flat. ------------

POINT = 0.45           # length of the point, as a share of the stroke's thickness
POINT_MAX = 100        # longest point, so bold weights don't turn into spikes
BAR_SHORT = 110        # how much is taken off the middle bar of E and F
TIP_OUT = 0.25         # share of the point that goes past the old flat end, or strokes look short


def sharpen(m, p, ends):
    """Turn flat stroke ends into points. Each end is the index of its first corner."""
    size, tips, moved = len(p), {}, list(p)
    for i in ends:
        corners = (i, i - 1), ((i + 1) % size, (i + 2) % size)
        ux = uy = 0  # the way the stroke is heading
        for c, beside in corners:
            dx, dy = p[c][0] - p[beside][0], p[c][1] - p[beside][1]
            ux, uy = ux + dx / math.hypot(dx, dy), uy + dy / math.hypot(dx, dy)
        ux, uy = ux / math.hypot(ux, uy), uy / math.hypot(ux, uy)
        a, b = p[i], p[(i + 1) % size]
        length = min(POINT_MAX * m.unit, abs((b[0] - a[0]) * uy - (b[1] - a[1]) * ux) * POINT)
        tip = [(a[k] + b[k]) / 2 + (ux, uy)[k] * length * TIP_OUT for k in (0, 1)]
        tips[i] = (*tip, True)
        for c, beside in corners:
            dx, dy = p[c][0] - p[beside][0], p[c][1] - p[beside][1]
            move = ((tip[0] - p[c][0]) * ux + (tip[1] - p[c][1]) * uy - length) / (dx * ux + dy * uy)
            for q in [c] if p[beside][2] else [c, beside]:
                moved[q] = moved[q][0] + dx * move, moved[q][1] + dy * move, moved[q][2]
    return [q for i in range(size) for q in ([moved[i], tips[i]] if i in tips else [moved[i]])]


def arrow_bar(name):
    """E and F: the middle bar is shorter than the top one and ends in a point."""
    def draw(m):
        paths = [points(p) for p in m.outline(name)]
        # The end of the middle bar is the rightmost upright edge around half height.
        x, path, end = max((p[i][0], p, i) for p in paths for i in range(len(p) - 1)
                           if 0.35 < (p[i][1] + p[i + 1][1]) / 2 / m.cap < 0.65
                           and abs(p[i + 1][0] - p[i][0] - (p[i + 1][1] - p[i][1]) * m.slant) < 5)
        for i in (end, end + 1):
            path[i] = path[i][0] - BAR_SHORT * m.unit, path[i][1], True
        return [make_path(sharpen(m, p, [end] if p is path else [])) for p in paths], m.layer(name).width
    return draw


def arrow_ends(name):
    """h, k and r: flat tops become points."""
    def draw(m):
        paths = [points(p) for p in m.outline(name)]
        top = max(y for p in paths for _, y, _ in p)
        ends = [[i for i in range(len(p) - 1) if p[i][2] and p[i + 1][2] and p[i][1] == p[i + 1][1] in (m.xheight, top)]
                for p in paths]
        return [make_path(sharpen(m, p, e)) for p, e in zip(paths, ends)], m.layer(name).width
    return draw


# --- Lift-off: upright strokes end in a slight upward cut -------------------------------

LIFT = 0.22            # steepness of the cut


def lift_off(name):
    def draw(m):
        paths = m.outline(name)
        top = max(n.position.y for p in paths for n in p.nodes if n.type != "offcurve")
        level = m.xheight if name in X_HEIGHT_STEMS else top
        for path in paths:
            nodes = path.nodes
            for i, b in enumerate(nodes):
                a = nodes[i - 1]
                if a.type == "offcurve" or b.type == "offcurve" or not a.position.y == b.position.y == level:
                    continue
                left, right = sorted((a, b), key=lambda n: n.position.x)
                drop = (right.position.x - left.position.x) * LIFT
                left.position.x -= drop * m.slant
                left.position.y -= drop
        return paths, m.layer(name).width
    return draw


X_HEIGHT_STEMS = ["idotless", "jdotless", "m", "n", "p", "q", "r", "u", "g"]
ASCENDERS = ["b", "d", "h", "k", "l", "l.ss02", "t", "one"]


# --- Long landing: tails run out flat before stopping -----------------------------------

LANDING = 110          # how much further tails run


def landing_y(m):
    paths = m.outline("y")
    n = paths[0].nodes
    bottom = n[2].position.y
    top, end = bottom + m.bar, n[24].position.x - LANDING
    run = n[2].position.x - end
    for i, x, y in ((24, end, bottom), (0, end + run / 3, bottom), (1, end + run * 2 / 3, bottom),
                    (23, end + m.bar * m.slant, top), (21, n[21].position.x, top), (22, n[22].position.x, top)):
        n[i].position.x, n[i].position.y = x, y
    return paths, m.layer("y").width


def landing_g(m):
    paths = m.outline("g")
    if m.mono and m.slant:  # the mono's italic g already has a flat tail
        return paths, m.layer("g").width
    n = paths[0].nodes[21 if m.mono else 23:]
    top, bottom = n[0].position.y, n[7].position.y
    end = n[4].position.x
    upper, lower = n[0].position.x - end, n[7].position.x - end
    for i, x, y in ((1, end + upper * 2 / 3, top), (2, end + upper / 3, top), (3, end + m.bar * m.slant, top),
                    (4, end, bottom), (5, end + lower / 3, bottom), (6, end + lower * 2 / 3, bottom)):
        n[i].position.x, n[i].position.y = x, y
    return paths, m.layer("g").width


def landing_Q(m):
    bowl = m.outline("O")
    xs = [p.position.x for path in bowl for p in path.nodes]
    bottom = min(p.position.y for path in bowl for p in path.nodes)
    width = m.layer("Q").width + (0 if m.mono else LANDING / 2)
    start, end, lean = (min(xs) + max(xs)) / 2, max(xs) + (0 if m.mono else LANDING / 2), m.bar * m.slant
    tail = make_path([(start, bottom, True), (end, bottom, True), (end + lean, bottom + m.bar, True),
                      (start + lean, bottom + m.bar, True)])
    return bowl + [tail], width


def landing_R(m):
    bowl, leg = m.outline("R")
    foot_r, top_r, top_l, foot_l = [(n.position.x, n.position.y) for n in leg.nodes]
    thick = min(m.bar, top_r[1] * 0.4)
    end = foot_r[0] + LANDING * 0.6

    def along(a, b, t):
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

    def bend(a, corner, b):  # on-curve a, then a soft corner, then on-curve b
        return [(*a, True), (*along(a, corner, 0.6), False), (*along(b, corner, 0.6), False), (*b, True)]

    corner = along(foot_r, top_r, thick / top_r[1])
    under = bend(along(foot_l, top_l, 0.3), foot_l, (foot_l[0] + (end - foot_l[0]) * 0.6, 0))
    over = bend((corner[0] + (end - corner[0]) * 0.6, thick), corner, along(corner, top_r, 0.35))
    pts = [(*top_l, True), *under, (end, 0, True), (end + thick * m.slant, thick, True), *over, (*top_r, True)]
    return [bowl, make_path(pts)], m.layer("R").width + LANDING * 0.6


# --- Single letters ---------------------------------------------------------------------

A_SWEEP = 0.35         # steepness of the a's connecting stroke where it meets the stem
CURL_WEIGHT = 1.02     # extra weight where the x's leg bends, as bends look thinner
X_WEIGHT = 0.92        # thickness of both strokes of the x, next to other diagonals


def swept_a(m):
    """a: the bowl joins the stem in one rising curve. The italic a has no such stroke, so it is left alone."""
    paths = m.outline("a")
    if m.slant:
        return paths, m.layer("a").width
    outer, inner = points(paths[0]), points(paths[1])
    # Corners: where the stroke meets the stem, the bowl's left side, and where the counter carries on.
    joint, left, rest = (28, 32, 7) if m.mono else (20, 26, 9)
    stem, top = outer[joint][:2]
    bottom = inner[6][1] if m.mono else top - (outer[23][1] - inner[5][1]) * 1.1

    def sweep(y, left):  # handles for the curve from the stem at height y to the bowl's left side
        reach = (stem - left[0]) * 0.5
        near = (stem - reach, y - reach * A_SWEEP, False)
        return near, (left[0], left[1] + (near[1] - left[1]) * 0.7, False)

    upper, lower = sweep(top, outer[left]), sweep(bottom, inner[2])
    return [make_path(outer[:joint + 1] + [*upper] + outer[left:]),
            make_path(inner[:3] + [*lower[::-1], (stem, bottom, True)] + inner[rest:])], m.layer("a").width


def cross(a, b, c, d):
    """Where the line a-b meets the line c-d."""
    rx, ry, sx, sy = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / (rx * sy - ry * sx)
    return a[0] + rx * t, a[1] + ry * t


def straight_A(m):
    """A: a flat top, and inner edges that run straight up to a point instead of bending."""
    paths = m.outline("A")
    p = points(paths[0])
    peak = cross(p[0], p[1], p[9], p[8])
    return [make_path([p[0], (*peak, True), *p[9:]])] + paths[1:], m.layer("A").width


def even_strokes(m, stroke, rise, fall):
    """The x's stroke thickness, and how wide each diagonal must be cut so both keep it, even when slanted."""
    thick = stroke / math.hypot(fall, 1)
    return thick, thick * math.hypot(rise + m.slant, 1), thick * math.hypot(fall - m.slant, 1)


def stroke_at(low, high, h, wide):
    """A straight stroke between two centre points, cut flat at both ends."""
    return [(low - wide / 2, 0), (low + wide / 2, 0), (high + wide / 2, h), (high - wide / 2, h)]


def beside(centre, away):
    """Handles for a curve that runs alongside another at a steady distance."""
    moved = []
    for a, b in zip(centre, centre[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        nx, ny = -dy / math.hypot(dx, dy) * away, dx / math.hypot(dx, dy) * away
        moved.append(((a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny)))
    return cross(*moved[0], *moved[1]), cross(*moved[1], *moved[2])


def flick_x(m):
    """x: a straight diagonal, crossed by a stroke that curves out flat along the baseline."""
    n = m.outline("x")[0].nodes
    h = m.xheight

    def upright(i):  # undo the italic slant, so one drawing serves both styles
        return n[i].position.x - (n[i].position.y - h / 2) * m.slant

    # Corners: both sides of the left foot, then the top right and top left.
    foot_r, foot_l, top_r, top_l = (0, 11, 5, 9) if m.mono else (0, 27, 13, 24)
    stroke = (upright(foot_r) - upright(foot_l)) * X_WEIGHT
    foot, head = upright(foot_l), upright(top_r) - stroke
    top, cx = upright(top_l) + stroke / 2, (foot + head + stroke) / 2
    thick, wide, sweep_wide = even_strokes(m, stroke, (head - foot) / h, (cx - top) / (h / 2))
    diagonal = stroke_at(foot + stroke / 2, head + stroke / 2, h, wide)

    # The curl's centre line: from the crossing, in line with the top half, then flat along the baseline.
    half, lean = thick / 2, (cx - top) / (h / 2)
    tip = min(POINT_MAX * m.unit, thick * POINT) * TIP_OUT
    end = 2 * cx - diagonal[0][0] - tip  # with its point, the right leg reaches as far out as the left
    drop = (h / 2 - half) * 0.6
    centre = [(cx, h / 2), (cx + drop * lean, h / 2 - drop), (end - (end - cx) * 0.45, half), (end, half)]
    centre = [(x + (y - h / 2) * m.slant, y) for x, y in centre]

    def edge(side):
        return [(cx + side * sweep_wide / 2, h / 2, True),
                *((x - (y - h / 2) * m.slant, y, False) for x, y in beside(centre, half * side * CURL_WEIGHT)),
                (end, half + side * half, True)]

    sweep = [(top - sweep_wide / 2, h, True), *edge(-1), *edge(1)[::-1], (top + sweep_wide / 2, h, True)]
    shapes = [sharpen(m, [(*q, True) for q in diagonal], [2]), sharpen(m, sweep, [4, 9])]
    return ([make_path([(x + (y - h / 2) * m.slant, y, on) for x, y, on in p]) for p in shapes],
            m.layer("x").width if m.mono else round(2 * cx))  # the same room on both sides


E_TILT = 0.12          # rise of the crossbar per unit of width


def tilted_e(m):
    """e: the crossbar climbs to the right. The italic e has no straight bar, so it is left alone."""
    paths = m.outline("e")
    if not m.slant:
        nodes = paths[0].nodes
        # The bar is the only run of six on-curve points in a row.
        i = next(i for i in range(len(nodes)) if all(nodes[i + j - len(nodes)].type != "offcurve" for j in range(6)))
        bar = [nodes[i + j - len(nodes)] for j in range(6)]
        centre = (min(n.position.x for n in bar) + max(n.position.x for n in bar)) / 2
        for n in bar:
            n.position.y += (n.position.x - centre) * E_TILT
    return paths, m.layer("e").width


def half_foot_r(m):
    """Mono r: the foot only sticks out to the left."""
    r = points(m.outline("r")[0])
    i = next(i for i, p in enumerate(r) if p[1] > m.xheight / 2)  # up the right side of the stem
    x, y, _ = r[i]
    return [make_path([(x - y * m.slant, 0, True), *r[i:]])], m.layer("r").width


def half_foot_l(m):
    """Mono l: the foot only sticks out to the right. The italic l is already like that."""
    paths = m.outline("l")
    if not m.slant:
        stem, foot = (p.nodes for p in paths)
        stem[0].position.y = stem[11].position.y = 0
        foot[2].position.x = foot[3].position.x = (stem[0].position.x + stem[11].position.x) / 2
    return paths, m.layer("l").width


# Ideas are applied in this order. Arrow ends come first, so lift-off leaves those letters alone.
IDEAS = {
    "arrow-ends": {"E": arrow_bar("E"), "F": arrow_bar("F"), **{name: arrow_ends(name) for name in "rkh"}},
    "lift-off": {name: lift_off(name) for name in X_HEIGHT_STEMS + ASCENDERS},
    "long-landing": {"y": landing_y, "g": landing_g, "Q": landing_Q, "R": landing_R},
    "swept-a": {"a": swept_a},
    "straight-A": {"A": straight_A},
    "flick-x": {"x": flick_x},
    "tilted-e": {"e": tilted_e},
}

# The mono leaves out letters that already have the detail, or whose wide slabs don't suit it.
MONO_IDEAS = {
    "arrow-ends": {"E": arrow_bar("E"), "F": arrow_bar("F"), "k": arrow_ends("k"), "h": arrow_ends("h")},
    "lift-off": {name: lift_off(name) for name in "mnpqubdt"},
    "long-landing": {"g": landing_g, "Q": landing_Q},
    "swept-a": {"a": swept_a},
    "flick-x": {"x": flick_x},
    "half-foot": {"r": half_foot_r, "l": half_foot_l},
}


def install(font, letter, drawn):
    """Swap in the new drawing. Accented and tabular versions follow; flipped or scaled reuses keep the old shape."""
    target = font.glyphs[letter]
    for master in font.masters:
        layer = target.layers[master.id]
        paths, width = drawn[master.id]
        for glyph in font.glyphs:
            user = glyph.layers[master.id]
            if user is None or not any(c.name == letter for c in user.components):
                continue
            shapes = []
            for s in user.shapes:
                if isinstance(s, GSPath) or s.name != letter:
                    shapes.append(s)
                elif tuple(s.transform)[:4] == (1, 0, 0, 1):
                    shapes.append(s)
                    if user.width == layer.width:
                        user.width = width
                else:
                    shapes += placed([p.clone() for p in layer.paths], s)
            user.shapes = shapes
        layer.shapes, layer.width = paths, width


def apply_quirks(font, ideas):
    table = MONO_IDEAS if font.upm == 1000 else IDEAS
    for idea in ideas:
        if idea not in {**IDEAS, **MONO_IDEAS}:
            raise SystemExit(f"design.toml: no idea called {idea!r}. Choose from: {', '.join({**IDEAS, **MONO_IDEAS})}")
    for idea in [i for i in table if i in ideas]:
        masters = [Master(font, m) for m in font.masters]
        # Draw the whole idea first, so no letter builds on another's new shape.
        drawn = {c: {m.id: draw(m) for m in masters} for c, draw in table[idea].items()}
        for letter, layers in drawn.items():
            install(font, letter, layers)
