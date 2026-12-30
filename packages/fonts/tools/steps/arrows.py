"""Draw Compose Mono's arrows and its box-drawing characters (U+2500 to U+257F). The base mono has neither.

Stroke and height come from the font's own hyphen: single shafts match its thickness and centre,
so `-`, `─` and `→` sit on one line. Heavy box lines are two strokes thick; double ones are two strokes with a
one-stroke gap.

Arrows have open chevrons with slightly lighter diagonals. The returns have square corners throughout.
Other arrows use the same small fillet as soften.py.

Box-drawing characters are assembled from their Unicode names ("DOWN LIGHT AND RIGHT HEAVY"), which say what each of
the four arms looks like. Their corners stay square and they reach past the cell, because they have to join:
  sideways  LAP units on each side, so no hairline shows between two cells.
  upwards   far enough to join at line heights up to LEADING, which is what a CSS code block uses. Set tighter, the
            ends lie over each other. OS/2's Windows ascent and descent are left covering only the letters: widening
            them would open up the line spacing in Windows apps that read them, and a box line clipped there still
            fills its own line.
Dashed lines and diagonals stay within the font's own line height, where their pattern repeats.

Rewrites fonts/ComposeMono/variable/ComposeMono.ttf and its woff2 in place. Safe to run twice. Run it after
harmonize.py, the last pass that reshapes outlines, and before bearings.py (bun run build does it).
"""
import math
import unicodedata

import pathops
from fontTools.agl import UV2AGL
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPointPen
from fontTools.ttLib import TTFont

from tools.lib.fonts import FILES, ROOT, save

PATH = FILES["Mono"]

LAP = 20         # units a box line runs past each side of its cell
LEADING = 1600   # units: the loosest line height, 1.6, at which box lines still join from one line to the next
DASH = 2 / 3     # share of each dash's period that is ink
RADIUS = 12      # the fillet on arrow corners, the same as soften.py's
SHARE = 0.34     # a fillet never takes more than this share of an edge, as in soften.py
WING = 0.8       # stroke relative to the shaft, to keep the small chevrons open
TUCK = 4         # units a shaft runs into its head, so the two merge

BOX = range(0x2500, 0x2580)
UNICODE_RANGES = {37, 43}  # OS/2 bits for Arrows and Box Drawing
WEIGHTS = {"LIGHT": 1, "SINGLE": 1, "HEAVY": 2, "DOUBLE": 3}
SIDES = {"UP": "U", "DOWN": "D", "LEFT": "L", "RIGHT": "R", "HORIZONTAL": "LR", "VERTICAL": "UD"}
DASHES = {"DOUBLE DASH": 2, "TRIPLE DASH": 3, "QUADRUPLE DASH": 4}
OPPOSITE = {"L": "R", "R": "L", "U": "D", "D": "U"}
ACROSS = {"L": "UD", "R": "UD", "U": "LR", "D": "LR"}


def polygon(*points):
    path = pathops.Path()
    pen = path.getPen()
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()
    return path


def rect(x0, y0, x1, y1):
    return polygon((x0, y0), (x0, y1), (x1, y1), (x1, y0))


def merge(solids, holes=()):
    """One path: the union of the solids with the holes cut out."""
    builder = pathops.OpBuilder(fix_winding=True, keep_starting_points=False)
    for path in solids:
        builder.add(path, pathops.PathOp.UNION)
    for path in holes:
        builder.add(path, pathops.PathOp.DIFFERENCE)
    return builder.resolve()


def arc(pen, centre, radius, start, end, steps):
    """Quadratic curves along a circle, from angle start to angle end in degrees. The pen is already at the start."""
    step = math.radians(end - start) / steps
    for i in range(steps):
        a = math.radians(start) + i * step
        reach = radius / math.cos(step / 2)
        pen.qCurveTo(
            (centre[0] + reach * math.cos(a + step / 2), centre[1] + reach * math.sin(a + step / 2)),
            (centre[0] + radius * math.cos(a + step), centre[1] + radius * math.sin(a + step)))


# ---------------------------------------------------------------- box drawing

def arms(name):
    """{"D": 1, "R": 2} for "... DOWN LIGHT AND RIGHT HEAVY": the weight of each arm. A part that names no weight
    has the weight of the part before it."""
    found, weight = {}, None
    for part in name.split(" AND "):
        words = part.split()
        weight = next((WEIGHTS[w] for w in words if w in WEIGHTS), weight)
        for word in words:
            found.update(dict.fromkeys(SIDES.get(word, ""), weight))
    return found


class Box:
    """Draws box characters for a cell of the given width around the centre (cx, cy), with strokes `t` thick."""

    def __init__(self, cell, cy, t, ascent, descent):
        self.cell, self.cx, self.cy, self.t = cell, cell / 2, cy, t
        self.ascent, self.descent = ascent, descent
        spare = (LEADING - (ascent - descent)) / 2  # CSS shares the extra line height equally above and below
        self.edge = {"L": -LAP, "R": cell + LAP, "U": ascent + spare + LAP, "D": descent - spare - LAP}

    def strip(self, side, half, back, beyond=0):
        """A strip `2 * half` thick from the cell's edge on one side to `back` units past the centre."""
        edge = self.edge[side] + (beyond if side in "RU" else -beyond)
        if side in "LR":
            return rect(min(edge, self.cx - back), self.cy - half, max(edge, self.cx + back), self.cy + half)
        return rect(self.cx - half, min(edge, self.cy - back), self.cx + half, max(edge, self.cy + back))

    def lines(self, found):
        half = {1: self.t / 2, 2: self.t, 3: self.t * 3 / 2}
        solids, holes = [], []
        for side, weight in found.items():
            crossing = [found[s] for s in ACROSS[side] if s in found]
            solids.append(self.strip(side, half[weight], max((half[w] for w in crossing), default=0)))
            if weight != 3:
                continue
            # The gap of a double line opens into another double line's gap, runs on under a single line that only
            # branches off, and stops at a single line that it starts from or that passes through.
            if 3 in crossing:
                back = self.t / 2
            elif crossing and (len(crossing) == 2 or found.get(OPPOSITE[side]) != 3):
                back = -self.t / 2
            else:
                back = 0
            holes.append(self.strip(side, self.t / 2, back, beyond=LAP))
        return merge(solids, holes)

    def dashes(self, found, count):
        half = self.t / 2 * max(found.values())
        low, high = (0, self.cell) if "L" in found else (self.descent, self.ascent)
        period = (high - low) / count
        spans = [(low + (i + (1 - DASH) / 2) * period, low + (i + (1 + DASH) / 2) * period) for i in range(count)]
        if "L" in found:
            return merge([rect(a, self.cy - half, b, self.cy + half) for a, b in spans])
        return merge([rect(self.cx - half, a, self.cx + half, b) for a, b in spans])

    def corner(self, found):
        """A rounded corner: a quarter circle as wide as half the cell, then straight to the edge."""
        across, along = (next(s for s in pair if s in found) for pair in ("LR", "UD"))
        sx, sy = 1 if across == "R" else -1, 1 if along == "U" else -1
        far_x, far_y = abs(self.edge[across] - self.cx), abs(self.edge[along] - self.cy)
        r, h = self.cx, self.t / 2
        path = pathops.Path()
        pen = path.getPen()
        pen.moveTo((far_x, -h))
        pen.lineTo((r, -h))
        arc(pen, (r, r), r + h, 270, 180, 3)
        pen.lineTo((-h, far_y))
        pen.lineTo((h, far_y))
        pen.lineTo((h, r))
        arc(pen, (r, r), r - h, 180, 270, 3)
        pen.lineTo((far_x, h))
        pen.closePath()
        return merge([path.transform(sx, 0, 0, sy, self.cx, self.cy)])

    def diagonals(self, rising, falling):
        rise = self.ascent - self.descent
        run = self.cell / rise                                  # sideways units per unit of height
        half = self.t / 2 * math.hypot(self.cell, rise) / rise  # half the stroke, measured along a row
        middle = (self.ascent + self.descent) / 2
        low, high = self.descent - LAP, self.ascent + LAP
        solids = []
        for slope in [run] * rising + [-run] * falling:
            at_low, at_high = (self.cx + (y - middle) * slope for y in (low, high))
            solids.append(polygon((at_low - half, low), (at_high - half, high),
                                  (at_high + half, high), (at_low + half, low)))
        return merge(solids)

    def draw(self, code):
        name = unicodedata.name(chr(code)).removeprefix("BOX DRAWINGS ")
        if "DIAGONAL" in name:
            cross = "CROSS" in name
            return self.diagonals(cross or "UPPER RIGHT" in name, cross or "UPPER LEFT" in name)
        found = arms(name)
        if "ARC" in name:
            return self.corner(found)
        count = next((n for words, n in DASHES.items() if words in name), 0)
        return self.dashes(found, count) if count else self.lines(found)


# ---------------------------------------------------------------- arrows

def arrow(points, t, head, shafts=1, both=False):
    """An arrow along a centreline that ends at its tip, `head` units long at the head. Returns its pieces."""
    pieces = []
    # Keep the gap between paired shafts as wide as either stroke.
    stroke = t if shafts == 1 else t * WING
    offsets = [0] if shafts == 1 else [-stroke, stroke]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        length = math.dist(a, b)
        ux, uy = (b[0] - a[0]) / length, (b[1] - a[1]) / length

        def at(along, off):
            return a[0] + ux * along - uy * off, a[1] + uy * along + ux * off

        def chevron(tip, direction):
            # A 90-degree join with square-cut ends. The inner corner is one projected stroke behind the tip.
            inset = t * WING / math.sqrt(2)

            def point(back, side):
                return at(tip - direction * back, side)

            return polygon(point(0, 0), point(head, head), point(head + inset, head - inset),
                           point(2 * inset, 0), point(head + inset, inset - head), point(head, -head))

        first, last = i == 0, i == len(points) - 2
        if last:
            pieces.append(chevron(length, 1))
        if both and first:
            pieces.append(chevron(0, -1))
        for off in offsets:
            # Stop inside the wing at the shaft's outer edge. Extend through bends to cover the corner.
            stop = abs(off) + stroke / 2 + TUCK
            start = (stop if both else 0) if first else -t / 2
            end = length - stop if last else length + stroke / 2
            pieces.append(polygon(at(start, off - stroke / 2), at(start, off + stroke / 2),
                                  at(end, off + stroke / 2), at(end, off - stroke / 2)))
    return pieces


def returns(cx, cy, t):
    """Short hooks and full U-turns. Rotate the latter clockwise in Unicode order, starting with a bend on the right."""
    def turn(points):
        return arrow([(cx + x, cy + y) for x, y in points], t, 160)

    hooks = {code: turn([(side * 75, 135), (-side * 210, 135), (-side * 210, -135), (side * 250, -135)])
             for code, side in ((0x21A9, -1), (0x21AA, 1))}
    points = [(-245, -135), (210, -135), (210, 135), (-245, 135)]
    for code in range(0x2B8C, 0x2B90):
        # Centre the vertical returns by their ink, including the wing that projects past the shaft.
        shift = {0x2B8D: -60, 0x2B8F: 60}.get(code, 0)
        hooks[code] = turn([(x + shift, y) for x, y in points])
        points = [(y, -x) for x, y in points]
    return hooks


def arrows(cx, cy, t):
    """{code point: pieces}. Straight arrows are centred on (cx, cy)."""
    drawn = {}
    turns = {"left": (-1, 0), "up": (0, 1), "right": (1, 0), "down": (0, -1)}

    def line(way, half):
        dx, dy = turns[way]
        return [(cx - dx * half, cy - dy * half), (cx + dx * half, cy + dy * half)]

    for code, way in zip(range(0x2190, 0x2194), turns):
        drawn[code] = arrow(line(way, 250 if way in ("left", "right") else 320), t, 185)
    for code, way in zip(range(0x21D0, 0x21D4), turns):
        drawn[code] = arrow(line(way, 260 if way in ("left", "right") else 320), t, 215, shafts=2)
    drawn[0x2194] = arrow(line("right", 270), t, 155, both=True)
    drawn[0x2195] = arrow(line("up", 320), t, 155, both=True)
    drawn[0x21D4] = arrow(line("right", 265), t, 205, shafts=2, both=True)
    drawn[0x21D5] = arrow(line("up", 340), t, 205, shafts=2, both=True)
    for code, (dx, dy) in zip(range(0x2196, 0x219A), ((-1, 1), (1, 1), (1, -1), (-1, -1))):
        # a right-angled head, so its two outer edges run level and upright
        drawn[code] = arrow([(cx - dx * 215, cy - dy * 215), (cx + dx * 215, cy + dy * 215)], t, 190)

    top, bottom = cy + 320, cy - 320
    for up, down, side in ((0x21B0, 0x21B2, 1), (0x21B1, 0x21B3, -1)):  # up or down, then sideways to the tip
        stem, tip = cx + side * 200, cx - side * 250
        drawn[up] = arrow([(stem, bottom), (stem, top - 150), (tip, top - 150)], t, 165)
        drawn[down] = arrow([(stem, top), (stem, bottom + 150), (tip, bottom + 150)], t, 165)
    drawn[0x21B4] = arrow([(cx - 250, top - 100), (cx + 100, top - 100), (cx + 100, bottom)], t, 165)
    drawn[0x21B5] = arrow([(cx + 220, cy + 220), (cx + 220, cy - 80), (cx - 250, cy - 80)], t, 190)
    drawn[0x21C6] = (arrow([(cx + 250, cy + 130), (cx - 250, cy + 130)], t, 165)
                     + arrow([(cx - 250, cy - 130), (cx + 250, cy - 130)], t, 165))
    return drawn


# ---------------------------------------------------------------- into the font

def contours(path):
    """[(x, y, on-curve)] for each contour of a path."""
    pen, out = RecordingPen(), []
    path.draw(pen)
    for op, args in pen.value:
        if op == "moveTo":
            out.append([(*args[0], True)])
        elif op in ("lineTo", "qCurveTo"):
            out[-1] += [(*p, False) for p in args[:-1]] + [(*args[-1], True)]
        elif op == "closePath" and out[-1][0] == out[-1][-1]:
            out[-1].pop()
    return out


def rounded(points):
    """The contour with a fillet on each corner between two straight edges."""
    out, n = [], len(points)
    for i, (x, y, on) in enumerate(points):
        before, after = points[i - 1], points[(i + 1) % n]
        if not (on and before[2] and after[2]):
            out.append((x, y, on))
            continue
        for k, (nx, ny, _) in enumerate((before, after)):
            length = math.dist((x, y), (nx, ny))
            share = min(RADIUS, SHARE * length) / length
            out.append((x + (nx - x) * share, y + (ny - y) * share, True))
            if k == 0:
                out.append((x, y, False))
    return out


def outline(shapes):
    pen = TTGlyphPointPen(None)
    for points in shapes:
        pen.beginPath()
        for x, y, on in points:
            pen.addPoint((round(x), round(y)), "line" if on else None)
        pen.endPath()
    return pen.glyph()


def add(font, code, glyph, cell):
    name = font.getBestCmap().get(code) or UV2AGL.get(code, "")
    if not name or name.startswith("SF"):  # the old glyph list's names for box drawing say nothing
        name = f"uni{code:04X}"
    glyph.recalcBounds(font["glyf"])
    font["glyf"][name] = glyph
    font["hmtx"][name] = (cell, glyph.xMin)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[code] = name


def main():
    font = TTFont(PATH)
    hyphen, hhea = font["glyf"]["hyphen"], font["hhea"]
    hyphen.recalcBounds(font["glyf"])
    cell = font["hmtx"]["hyphen"][0]
    t, cy = hyphen.yMax - hyphen.yMin, (hyphen.yMax + hyphen.yMin) / 2
    drawn = arrows(cell / 2, cy, t)
    turns = returns(cell / 2, cy, t)
    for code, pieces in turns.items():
        add(font, code, outline(contours(merge(pieces))), cell)
    for code, pieces in drawn.items():
        add(font, code, outline([rounded(c) for c in contours(merge(pieces))]), cell)
    box = Box(cell, cy, t, hhea.ascent, hhea.descent)
    for code in BOX:
        add(font, code, outline(contours(box.draw(code))), cell)
    font.setGlyphOrder(font["glyf"].glyphOrder)
    font["OS/2"].setUnicodeRanges(font["OS/2"].getUnicodeRanges() | UNICODE_RANGES)
    save(font, PATH)
    print(f"{PATH.relative_to(ROOT)}: drew {len(drawn) + len(turns)} arrows and {len(BOX)} box-drawing characters")


if __name__ == "__main__":
    main()
