#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "skia-pathops==0.9.2"]
# ///
"""Build Compose Symbols, the icon font, from the icons in @compose/symbols.

Reads ../symbols/icons-svg/*.svg and ../symbols/icons-data/_codepoints.json, and writes
fonts/ComposeSymbols/{variable,webfonts} and fonts/ComposeSymbols/icons.sha256, which scripts/check-symbols.mts
compares with the icons so a changed icon cannot ship with an old font.

An icon sits in text like a wide capital. One grid unit is UNIT font units, so the 20-unit keyline circle is 1.41
capital heights across (SF Symbols uses 1.42), and the grid's middle sits at half the capital height of Compose Sans.
The advance is 1.2em, two cells of Compose Mono.

The `wght` axis has Compose Sans's three masters, and at each one the pen is as wide as the stem of Compose Sans's
capital I. A line icon is a path walked by a pen, so its outline is worked out afresh at each master: every piece of
curve gives the same points whatever the pen, which is what lets the font interpolate. Filled icons and the small
solid parts of line icons keep one shape at every weight, except dots, which grow with the pen.
"""
import hashlib
import json
import math
import re
from pathlib import Path

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.bezierTools import splitCubicAtT
from fontTools.pens.boundsPen import ControlBoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates, flagOverlapSimple
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.ttLib.tables.ttProgram import Program
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.varLib.iup import iup_delta_optimize

ROOT = Path(__file__).resolve().parent.parent
SYMBOLS = ROOT.parent / "symbols"
SANS = ROOT / "fonts/ComposeSans/variable/ComposeSans[opsz,wght].ttf"
OUT = ROOT / "fonts/ComposeSymbols"

UNIT = 50                      # font units per grid unit
GRID = 24
MASTERS = (100, 400, 950)      # the second is the default
HEAVIEST = 3.82                # grid units: the pen of the last master, also in packages/symbols/scripts/build.mts
WEIGHTS = {100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold",
           700: "Bold", 800: "ExtraBold", 900: "Black", 950: "ExtraBlack"}
STEP = math.radians(45)        # one quadratic turns at most this far
CORNER = math.radians(4)       # two pieces meeting at more than this make a corner
FLAT = math.radians(1)         # a piece turning less than this is a straight line


# ---------------------------------------------------------------- vectors

def sub(a, b): return a[0] - b[0], a[1] - b[1]
def along(p, d, k): return p[0] + d[0] * k, p[1] + d[1] * k
def cross(a, b): return a[0] * b[1] - a[1] * b[0]
def dot(a, b): return a[0] * b[0] + a[1] * b[1]
def turn(a, b): return math.atan2(cross(a, b), dot(a, b))
def left_of(d): return -d[1], d[0]


def unit(v):
    size = math.hypot(*v)
    return (v[0] / size, v[1] / size) if size > 1e-9 else None


# ---------------------------------------------------------------- the path the pen walks

class Piece:
    """A stretch of path that turns one way, by no more than STEP."""

    def __init__(self, curve):
        self.start, self.end = curve[0], curve[-1]
        chord = unit(sub(self.end, self.start))
        ways = [unit(sub(b, a)) for a, b in zip(curve, curve[1:])]
        ways = [w for w in ways if w] or [chord]
        self.enter, self.leave = ways[0], ways[-1]
        self.turn = turn(self.enter, self.leave)
        length = math.dist(self.start, self.end)
        self.radius = length / (2 * abs(math.sin(self.turn / 2))) if abs(self.turn) > FLAT else math.inf


def pieces(curve):
    if len(curve) == 2 or math.dist(curve[0], curve[-1]) < 1e-6:
        return [Piece(curve)] if math.dist(curve[0], curve[-1]) > 1e-6 else []
    # Where the curve changes from bending one way to bending the other, it must be cut.
    (ax, ay), (bx, by), (cx, cy) = (sub(curve[i + 1], curve[i]) for i in range(3))
    a = cross((ax, ay), (bx, by))
    b = cross((ax, ay), (cx, cy))
    c = cross((bx, by), (cx, cy))
    qa, qb, qc = a - b + c, b - 2 * a, a
    cuts = []
    if abs(qa) < 1e-9:
        cuts = [-qc / qb] if abs(qb) > 1e-9 else []
    elif qb * qb - 4 * qa * qc > 0:
        root = math.sqrt(qb * qb - 4 * qa * qc)
        cuts = [(-qb - root) / (2 * qa), (-qb + root) / (2 * qa)]
    out = []
    for part in splitCubicAtT(*curve, *sorted(t for t in cuts if 0.02 < t < 0.98)):
        probe = Piece(part)
        # Ends can agree while the middle loops round, so add up the turns between the handles.
        ways = [w for w in (unit(sub(q, p)) for p, q in zip(part, part[1:])) if w]
        total = sum(abs(turn(p, q)) for p, q in zip(ways, ways[1:]))
        count = max(1, math.ceil(total / STEP - 1e-6))
        out += [Piece(s) for s in splitCubicAtT(*part, *(i / count for i in range(1, count)))] if count > 1 else [probe]
    return out


def walks(d):
    """[(pieces, closed)] for each subpath of an SVG path."""
    pen, out = RecordingPen(), []
    parse_path(d, pen)
    for op, args in pen.value:
        if op == "moveTo":
            here = first = args[0]
            run = []
        elif op == "lineTo":
            run += pieces((here, args[0]))
            here = args[0]
        elif op == "curveTo":
            run += pieces((here, *args))
            here = args[-1]
        elif op == "qCurveTo":
            c, end = args
            third = lambda p: (p[0] + (c[0] - p[0]) * 2 / 3, p[1] + (c[1] - p[1]) * 2 / 3)
            run += pieces((here, third(here), third(end), end))
            here = end
        else:
            if op == "closePath" and math.dist(here, first) > 1e-3:
                run += pieces((here, first))
            if run:
                out.append((run, op == "closePath" or math.dist(run[0].start, run[-1].end) < 1e-3))
    return out


# ---------------------------------------------------------------- the outline of the pen's walk

def arc(at, a, b, h):
    """Round the outside of a corner: from direction a to direction b about a point, without its end points."""
    swing = turn(a, b)
    count = max(1, math.ceil(abs(swing) / STEP - 1e-6))
    out = []
    for i in range(count):
        t0, t1 = swing * i / count, swing * (i + 1) / count
        mid, reach = (t0 + t1) / 2, h / math.cos((t1 - t0) / 2)
        way = lambda t: (a[0] * math.cos(t) - a[1] * math.sin(t), a[0] * math.sin(t) + a[1] * math.cos(t))
        out.append((along(at, way(mid), reach), 0))
        if i < count - 1:
            out.append((along(at, way(t1), h), 1))
    return out


def side(run, closed, h):
    """The edge h to the left of the walk, as (point, on-curve) pairs. A bend tighter than the pen draws its inner
    edge at the bend's centre instead of past it, so no edge turns inside out."""
    out = []
    reach = [min(h, p.radius) if p.turn > 0 else h for p in run]
    for i, p in enumerate(run):
        k = reach[i]
        a, b = along(p.start, left_of(p.enter), k), along(p.end, left_of(p.leave), k)
        q = run[i - 1] if i or closed else None
        smooth = q and abs(turn(q.leave, p.enter)) < CORNER
        tight = q and (min(p.radius if p.turn > 0 else math.inf, q.radius if q.turn > 0 else math.inf) < 2)
        if not (smooth and not tight):
            out.append((a, 1))
        if abs(p.turn) > FLAT:
            # Tangents at the two ends meet here.
            s = cross(sub(b, a), p.leave) / cross(p.enter, p.leave)
            out.append((along(a, p.enter, s), 0))
        out.append((b, 1))
        n = run[(i + 1) % len(run)] if i < len(run) - 1 or closed else None
        if n:
            bend = turn(p.leave, n.enter)
            if bend < -CORNER:
                out += arc(p.end, left_of(p.leave), left_of(n.enter), h)
            elif bend > CORNER:
                out.append((p.end, 1))   # inside a corner, go by the corner itself
    return out


def back(run):
    out = []
    for p in reversed(run):
        r = Piece.__new__(Piece)
        r.start, r.end = p.end, p.start
        r.enter, r.leave = (-p.leave[0], -p.leave[1]), (-p.enter[0], -p.enter[1])
        r.turn, r.radius = -p.turn, p.radius
        out.append(r)
    return out


def stroke(run, closed, h):
    there, home = side(run, closed, h), side(back(run), closed, h)
    if closed:
        return [there, home]
    end, start = run[-1], run[0]
    # Half a turn round the front of the pen, by way of the direction it was heading.
    front = lambda at, way: arc(at, left_of(way), way, h) + [(along(at, way, h), 1)] + arc(
        at, way, (way[1], -way[0]), h)
    return [there + front(end.end, end.leave) + home + front(start.start, (-start.enter[0], -start.enter[1]))]


# ---------------------------------------------------------------- glyphs

PATH = re.compile(r"<path ([^>]*)/>")
ATTR = re.compile(r'([a-z-]+)="([^"]*)"')
ROUND = re.compile(r"^M([\d.]+) ([\d.]+)a([\d.]+) \3 0 1 0 ([\d.]+) 0a\3 \3 0 1 0 -\4 0Z?$")


def box(d):
    pen = ControlBoundsPen(None)
    parse_path(d, pen)
    return pen.bounds


def shapes(svg):
    """The icon's strokes, dots and solids, and the width of its pen when the others are 2 wide."""
    strokes, dots, solids, own = [], [], [], 2
    for raw in PATH.findall(svg):
        attrs = dict(ATTR.findall(raw))
        if "stroke" in attrs:
            strokes += walks(attrs["d"])
            own = float(attrs["stroke-width"])
            continue
        for d in re.findall(r"[Mm][^Mm]*", attrs["d"]) if "fill-rule" not in attrs else [attrs["d"]]:
            found = ROUND.match(d.strip())
            if found:
                x, y, r = (float(v) for v in found.groups()[:3])
                dots.append((x + r, y, r, d))
            else:
                solids.append(d)
    # A circle inside a solid part is a hole in it, such as a gear's.
    boxes = [box(d) for d in solids]
    holes = [dot for dot in dots if any(a < dot[0] < c and b < dot[1] < d for a, b, c, d in boxes)]
    return strokes, [dot[:3] for dot in dots if dot not in holes], solids + [dot[3] for dot in holes], own


def solid(paths):
    """Solid parts as TrueType contours of (point, on-curve), merged, outside edges clockwise."""
    if not paths:
        return []
    path = pathops.Path()
    # Work large: skia rounds to a fixed step.
    parse_path("".join(paths), TransformPen(path.getPen(glyphSet=None), (64, 0, 0, -64, 0, 0)))
    path.simplify(fix_winding=True, keep_starting_points=False, clockwise=True)
    pen = TTGlyphPen(None)
    path.draw(TransformPen(Cu2QuPen(pen, 0.2), (1 / 64 * UNIT, 0, 0, 1 / 64 * UNIT, 0, 0)))
    glyph = pen.glyph(dropImpliedOnCurves=False)
    contours, start = [], 0
    for end in glyph.endPtsOfContours if glyph.numberOfContours > 0 else []:
        contours.append([(tuple(glyph.coordinates[i]), glyph.flags[i] & 1) for i in range(start, end + 1)])
        start = end + 1
    return contours


def outline(svg, pen, middle):
    """The icon's contours in font units for a pen of the given width."""
    strokes, dots, solids, own = shapes(svg)
    h = pen / 2 / UNIT
    # Waves with nothing around them have a heavier pen, until the last master, where every icon has the same one.
    heavy = max(h, (own + (2 * h - 2) * (HEAVIEST - own) / (HEAVIEST - 2)) / 2)
    place = lambda p: (p[0] * UNIT, middle + (GRID / 2 - p[1]) * UNIT)
    out = []
    for run, closed in strokes:
        # The page's y runs down and the font's runs up, which turns every contour over: walk them backwards.
        out += [[(place(p), on) for p, on in reversed(c)] for c in stroke(run, closed, heavy)]
    for x, y, r in dots:
        size = r * (0.55 + 0.45 * heavy / (own / 2))
        ring = [((x + size, y), 1)]
        ways = [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 0)]
        for a, b in zip(ways, ways[1:]):
            ring += arc((x, y), a, b, size) + [(along((x, y), b, size), 1)]
        out.append([(place(p), on) for p, on in ring[:-1]])
    lift = middle + GRID / 2 * UNIT
    out += [[((x, y + lift), on) for (x, y), on in c] for c in solid(solids)]
    return out


def as_glyph(contours):
    glyph = Glyph()
    glyph.numberOfContours = len(contours)
    if not contours:
        return glyph
    glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for c in contours for (x, y), _ in c])
    glyph.flags = bytearray(on for c in contours for _, on in c)
    glyph.flags[0] |= flagOverlapSimple   # strokes cross, see overlaps.py
    ends, total = [], 0
    for c in contours:
        total += len(c)
        ends.append(total - 1)
    glyph.endPtsOfContours = ends
    glyph.program = Program()
    glyph.program.fromBytecode(b"")
    return glyph


# ---------------------------------------------------------------- the font

def stems():
    """Width of Compose Sans's capital I at each master."""
    widths = []
    for weight in MASTERS:
        font = instantiateVariableFont(TTFont(SANS), {"wght": weight, "opsz": 14})
        glyph = font["glyf"][font.getBestCmap()[ord("I")]]
        widths.append(glyph.xMax - glyph.xMin)
    return widths


def stamp(files):
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.name.encode() + b"\0" + path.read_bytes() + b"\0")
    return digest.hexdigest()


def build():
    points = json.loads((SYMBOLS / "icons-data/_codepoints.json").read_text())
    offset = int(points["filledOffset"], 16)
    files = sorted((SYMBOLS / "icons-svg").glob("*.svg"), key=lambda p: p.name)
    sans = TTFont(SANS)
    os2, hhea, middle = sans["OS/2"], sans["hhea"], sans["OS/2"].sCapHeight / 2
    pens = stems()

    glyphs, cmap, variations = {".notdef": as_glyph([]), "space": as_glyph([])}, {0x20: "space"}, {}
    for path in files:
        slug = path.stem
        line = slug.removesuffix("-filled")
        name = slug.replace("-", "_")
        svg = path.read_text()
        drawn = [as_glyph(outline(svg, pen, middle)) for pen in pens]
        if len({(len(g.coordinates), tuple(g.endPtsOfContours)) for g in drawn}) != 1:
            raise SystemExit(f"{slug}: its outline has different points at different weights")
        glyphs[name] = drawn[1]
        cmap[int(points["icons"][line], 16) + (offset if slug != line else 0)] = name
        moves = []
        for region, other in (((-1, -1, 0), drawn[0]), ((0, 1, 1), drawn[2])):
            deltas = [(a[0] - b[0], a[1] - b[1]) for a, b in zip(other.coordinates, drawn[1].coordinates)]
            if any(d != (0, 0) for d in deltas):
                ends = drawn[1].endPtsOfContours
                base = list(drawn[1].coordinates) + [(0, 0)] * 4
                size = len(deltas)
                packed = iup_delta_optimize(deltas + [(0, 0)] * 4, base, ends, 0.5)
                moves.append(TupleVariation({"wght": region}, packed))
                assert len(packed) == size + 4
        variations[name] = moves

    advance = GRID * UNIT
    order = list(glyphs)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    fb.setupHorizontalMetrics({n: (advance if n != "space" else 250, getattr(glyf[n], "xMin", 0) or 0) for n in order})
    fb.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent, lineGap=hhea.lineGap)
    fb.setupOS2(sTypoAscender=os2.sTypoAscender, sTypoDescender=os2.sTypoDescender, sTypoLineGap=os2.sTypoLineGap,
                usWinAscent=os2.usWinAscent, usWinDescent=os2.usWinDescent, sCapHeight=os2.sCapHeight,
                sxHeight=os2.sxHeight, fsSelection=os2.fsSelection, fsType=0, usWeightClass=400, achVendID="NONE", version=4)
    fb.setupPost(keepGlyphNames=True)
    version = "1.000"
    fb.setupNameTable({
        "copyright": "Copyright 2026 Matthew Blode. Modifications copyright 2026 Pages",
        "familyName": "Compose Symbols", "styleName": "Regular", "uniqueFontIdentifier": f"{version};ComposeSymbols-Regular",
        "fullName": "Compose Symbols Regular", "version": f"Version {version}", "psName": "ComposeSymbols-Regular",
        "manufacturer": "Pages", "description": "Based on Blode Icons by Matthew Blode, used under the MIT License.",
        "licenseDescription": "This Font Software is licensed under the MIT License.",
        "licenseInfoURL": "https://opensource.org/license/mit",
    }, mac=False)
    fb.setupFvar([("wght", MASTERS[0], MASTERS[1], MASTERS[2], "Weight")],
                 [{"location": {"wght": w}, "stylename": n} for w, n in WEIGHTS.items()])
    fb.setupGvar(variations)
    fb.setupStat([{"tag": "wght", "name": "Weight", "ordering": 0, "values": [
        {"value": w, "name": n, **({"flags": 2} if w == 400 else {})} for w, n in WEIGHTS.items()]}])
    for tag in ("gasp", "prep"):
        fb.font[tag] = newTable(tag)
        fb.font[tag].__dict__.update(sans[tag].__dict__)
    fb.font["head"].fontRevision = float(version)
    fb.font["head"].created = fb.font["head"].modified = sans["head"].modified   # same input, same file

    (OUT / "variable").mkdir(parents=True, exist_ok=True)
    (OUT / "webfonts").mkdir(parents=True, exist_ok=True)
    fb.font.recalcTimestamp = False
    fb.font.save(OUT / "variable/ComposeSymbols[wght].ttf")
    fb.font.flavor = "woff2"
    fb.font.save(OUT / "webfonts/ComposeSymbols-Variable.woff2")
    (OUT / "icons.sha256").write_text(stamp([*files, SYMBOLS / "icons-data/_codepoints.json"]) + "\n")
    print(f"Compose Symbols: {len(files)} icons, pen {pens} at wght {list(MASTERS)}")


if __name__ == "__main__":
    build()
