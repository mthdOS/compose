"""Grows Kyomi Glide Serif from the sans: horizontal strokes get thinner, and stroke ends get serifs.

Stroke ends are found on the regular weight, and every weight gets the same serifs, so the
results always interpolate.
"""
import math

from glyphsLib.glyphdata import get_glyph

from quirks import CURL_WEIGHT, X_WEIGHT, Master, beside, even_strokes, install, make_path, points, sharpen, stroke_at

CONTRAST = 0.5         # how much thinner horizontal strokes are: 0 is like the sans, 1 is hairline
REACH = 115            # how far serifs stick out
DIAGONAL_REACH = 0.75  # the same for diagonal strokes, as a share of that
TIP = 0.42             # thickness of a serif's outer edge, as a share of a horizontal stroke
SPACE = 55             # least room beside a serif at text sizes
SPACE_LARGE = 35       # the same in headlines
CURL = 1.5             # how much the x's right leg leans out at the foot, next to its top half
TUCK = 0.82            # how much it leans just below the crossing, which leaves room to curl

LETTERS = [*"ABDEFHIJKLMNPRTUVWXYZ", *"abdfhikmnpqruvwxyz", "idotless", "jdotless", "l", "l.ss02", "one"]
DIAGONAL = ["A", *"KMNVWXYkvwxy", "one", "four", "seven"]  # keep their thickness, and get shorter serifs
ARMS = "EFLTZz"        # letters whose horizontal strokes end in a beak
NO_FOOT = {"a": -1, "d": -1, "u": -1, "b": 1, "r": 1}  # sides without a foot: it would hit the bowl, or r's is halved


def is_kind(name, *kinds):
    return get_glyph(name).category in kinds


def add_contrast(font):
    """Thin out horizontal strokes by borrowing heights from the thin weight, and widths from each weight's own."""
    for glyph in font.glyphs:
        if not is_kind(glyph.name, "Letter", "Number"):
            continue
        heights = {i: [[n.position.y for n in p.nodes] for p in glyph.layers[font.masters[i].id].paths] for i in (0, 1)}
        for i, master in enumerate(font.masters):
            slant = Master(font, master).slant
            paths = glyph.layers[master.id].paths
            if [len(p.nodes) for p in paths] != [len(h) for h in heights[i % 2]]:
                continue
            skip = 1 if glyph.name == "A" else len(paths) if glyph.name in DIAGONAL else 0  # the A's bar does get thinner
            for path, thin in [*zip(paths, heights[i % 2])][skip:]:
                for node, y in zip(path.nodes, thin):
                    move = (y - node.position.y) * CONTRAST
                    node.position.x += move * slant
                    node.position.y += move


def upright(m, name):
    """The letter's points without its slant."""
    return [[(x - y * m.slant, y, on) for x, y, on in points(p)] for p in m.outline(name)]


def find(m, name):
    """The serifs a letter needs, as (kind, path, first corner, side)."""
    found = []
    for k, p in enumerate(upright(m, name)):
        size = len(p)
        for i in range(size):
            a, b, c, d = (p[(i + j) % size] for j in range(-1, 3))
            width = abs(c[0] - b[0])
            if not (b[2] and c[2]) or width < 20 or (name == "x" and not d[2]):  # the x's curled leg has its own foot
                continue
            foot = c[0] > b[0]
            # Slanted and pointed tops of upright strokes get a flag on their left.
            if not foot and b[1] - c[1] > 5 and abs(d[0] - c[0]) < 5 and c[1] - d[1] > m.xheight * 0.35 \
                    and b[1] - c[1] < width * 1.2:
                found.append(("flag", k, i, -1))
                continue
            levels = [0, m.cap, m.xheight] + ([min(y for _, y, _ in p)] if name in "pq" else [])
            if abs(b[1] - c[1]) > 3 or min(abs(b[1] - v) for v in levels) > 3:
                continue
            up = 1 if foot else -1  # from this edge into the letter
            ends = [(-up, b, a), (up, c, d)]  # side, corner, next point along the stroke
            lean = {}
            for side, corner, beyond in ends:
                rise = (beyond[1] - corner[1]) * up
                lean[side] = (beyond[0] - corner[0]) / rise if rise > 0 else 0
            for side, corner, beyond in ends:
                rise = (beyond[1] - corner[1]) * up
                if rise > m.bar * 1.6:
                    vertex = lean[side] * side > 0.12 and lean[-side] * side < 0.12  # V, W and A come to a point
                    if not vertex and not (foot and NO_FOOT.get(name) == side):
                        found.append(("slab", k, i, side))
                elif rise > 0 and name in ARMS:
                    found.append(("beak", k, i, side))
    return found


def serif_size(m):
    """Stem thickness, then a serif's thickness at its tip and where it meets the stem."""
    xs = [n.position.x - n.position.y * m.slant for n in m.outline("I")[0].nodes]
    stem, tip = max(xs) - min(xs), m.bar * TIP + 8
    return stem, tip, tip + min(stem, 190) * 0.25


def half_slab(x, y, up, side, reach, inner, tip, root):
    """A serif sticking out to one side of a stroke's corner."""
    return [(inner, y), (x + side * reach, y), (x + side * reach, y + up * tip), (x, y + up * root), (inner, y + up * root)]


def grow(m, name, serifs):
    paths = m.outline(name)
    flat = upright(m, name)
    stem, tip, root = serif_size(m)
    full = REACH * (DIAGONAL_REACH if name in DIAGONAL else 1)
    if name == "x":  # its thin leg gets a foot as wide as the curled one's
        feet = [[x for path in part for x, y, _ in path if y == 0] for part in (flat[:1], flat[2:])]
        full = (max(feet[1]) - min(feet[1]) - max(feet[0]) + min(feet[0])) / 2
    for kind, k, i, side in serifs:
        p = flat[k]
        b, c = p[i], p[(i + 1) % len(p)]
        reach = full
        if kind == "flag":
            slope = (b[1] - c[1]) / (b[0] - c[0])
            shape = [(b[0], b[1]), (c[0] - reach, c[1] - reach * slope), (c[0] - reach, c[1] - reach * slope - tip),
                     (c[0], c[1] - root), (b[0], c[1] - root)]
        else:
            up = 1 if c[0] > b[0] else -1
            corner, other = (c, b) if side == up else (b, c)
            x, y = corner[:2]
            # Two serifs facing each other inside a letter share the gap between them.
            gaps = [(q[0] - x) * side for path in flat for q in path if q[2] and abs(q[1] - y) < 3 and (q[0] - x) * side > 1]
            reach = min([full] + [gap * 0.36 for gap in gaps])
            if kind == "slab":
                inner = x - side * min(abs(c[0] - b[0]) - 3, stem * 1.2)  # just short of the far edge, or it shows
                shape = half_slab(x, y, up, side, reach, inner, tip, root)
            else:
                shape = [(x - side * m.bar, y), (x, y), (x, y + up * (m.bar + reach * 1.3)),
                         (x - side * tip, y + up * (m.bar + reach * 1.3)), (x - side * m.bar, y + up * m.bar * 0.9)]
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(shape, shape[1:] + shape[:1])) < 0:
            shape.reverse()
        paths.append(make_path([(x + y * m.slant, y, True) for x, y in shape]))
    return paths, m.layer(name).width


def curl_x(m, least):
    """x: the right leg curls out and lands on the same kind of foot as the left one."""
    n, h = m.outline("x")[0].nodes, m.xheight

    def upright(i):
        return n[i].position.x - (n[i].position.y - h / 2) * m.slant

    stroke = (upright(0) - upright(27)) * X_WEIGHT
    foot, head, left = upright(27), upright(13) - stroke, upright(24)
    lean = ((foot + head) / 2 - left) / (h / 2)  # sideways travel per unit of drop
    peak = left + stroke / 2  # centre of the curled stroke's top
    thick, wide, sweep_wide = even_strokes(m, stroke, (head - foot) / h, lean)
    cx, tuck, steep = (foot + head + stroke) / 2, lean * TUCK, lean * CURL

    # The straight stroke is as thin as the horizontal ones. Both legs stand on equally wide feet.
    thin, reach = wide * min(1, m.bar / thick), REACH * DIAGONAL_REACH
    foot_wide = thick * math.hypot(steep - m.slant, 1) * CURL_WEIGHT  # the curled leg's width on the baseline
    slab = (thin + foot_wide) / 2 + reach * 2
    edge_l, edge_r = foot + (stroke - wide) / 2, head + (stroke + wide) / 2
    low = edge_l - reach + slab / 2
    diagonal = stroke_at(low, edge_r - thin / 2, h, thin)

    # The curl starts steeper, then bends outwards and stands on a foot as far out as the left one.
    foot_x = 2 * cx - low
    elbow = (foot_x - cx - tuck * h / 2) / (steep - tuck)  # height where the two directions meet
    knee = foot_x - steep * elbow
    centre = [(cx, h / 2), (cx + (knee - cx) * 0.7, h / 2 + (elbow - h / 2) * 0.7),
              (foot_x + (knee - foot_x) * 0.7, elbow * 0.7), (foot_x, 0)]
    centre = [(x + (y - h / 2) * m.slant, y) for x, y in centre]

    def edge(side):
        return [(cx + side * sweep_wide / 2, h / 2, True),
                *((x - (y - h / 2) * m.slant, y, False) for x, y in beside(centre, thick / 2 * side * CURL_WEIGHT)),
                (foot_x + side * foot_wide / 2, 0, True)]

    sweep = [(peak - sweep_wide / 2, h, True), *edge(-1), *edge(1)[::-1], (peak + sweep_wide / 2, h, True)]
    _, tip, root = serif_size(m)
    reach, low_l, low_r = (slab - foot_wide) / 2, foot_x - foot_wide / 2, foot_x + foot_wide / 2
    feet = [half_slab(low_l, 0, 1, -1, reach, low_r, tip, root)[::-1],
            half_slab(low_r, 0, 1, 1, reach, low_l, tip, root)]
    shapes = [sharpen(m, [(*q, True) for q in diagonal], [2]), sharpen(m, sweep, [9]),
              *([(*q, True) for q in foot] for foot in feet)]
    return [make_path([(x + (y - h / 2) * m.slant, y, on) for x, y, on in p]) for p in shapes], low_r + reach + least


def room(m, name, paths, least):
    """How far to move a letter right, and how much to widen it, so its serifs clear the neighbours."""
    def edges(outline):
        xs = [x - (y - m.xheight / 2) * m.slant for p in outline for x, y, _ in points(p)]
        return min(xs), max(xs)

    (old_l, old_r), (new_l, new_r) = edges(m.outline(name)), edges(paths)
    left = max(0, least - new_l) if new_l < old_l - 1 else 0
    right = max(0, least - (m.layer(name).width - new_r)) if new_r > old_r + 1 else 0
    return left, left + right


def add_serifs(font):
    masters = [Master(font, m) for m in font.masters]
    install(font, "x", {m.id: curl_x(m, SPACE_LARGE if i % 2 else SPACE) for i, m in enumerate(masters)})
    drawn, moves = {}, {}
    for name in LETTERS:
        if font.glyphs[name]:
            serifs = find(masters[2], name)
            drawn[name] = {m.id: grow(m, name, serifs) for m in masters}
            for i, m in enumerate(masters):
                moves[name, m.id] = room(m, name, drawn[name][m.id][0], SPACE_LARGE if i % 2 else SPACE)
    for name, layers in drawn.items():
        install(font, name, layers)
    for m in masters:
        respace(font, m.id, moves)


def respace(font, master, moves):
    """Apply each letter's extra room, and carry its accents along."""
    def move(name):
        if (name, master) not in moves:
            layer = font.glyphs[name].layers[master] if font.glyphs[name] else None
            parts = [move(c.name) for c in layer.components] if layer else []
            moves[name, master] = (next((left for left, wider in parts if wider), 0), sum(wider for _, wider in parts))
        return moves[name, master]

    for glyph in font.glyphs:
        left, wider = move(glyph.name)
        layer = glyph.layers[master]
        if not wider or layer is None:
            continue
        layer.width += wider
        for path in layer.paths:
            for node in path.nodes:
                node.position.x += left
        for anchor in layer.anchors:
            anchor.position.x += left
        passed = 0  # room added by letters earlier in this one
        for part in layer.components:
            x, y = part.position
            own = move(part.name)[1]
            part.position = (x + (passed if own else left), y)
            passed += own
