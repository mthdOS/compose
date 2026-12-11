#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Soften the corners of the finished Compose fonts, the same way in every family.

Run after import-base.py and draw-serif.py (bun run build does all three). Every sharp corner between two
straight edges gets a small quadratic fillet. Corners are found on the Regular master and rounded on Thin,
Regular and Black alike, so the weights still interpolate. Corners that sit on another contour's edge, where a
serif joins its stem, are left alone.

Last, every curve that turns around between two points (the top of a fillet, the nose of a serif) is cut there,
so each extreme of the outline is an on-curve point. The curve itself does not change.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place.
"""
import math
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
RADIUS = 12      # font units at 1000 per em: how far the fillet reaches along each edge
MIN_TURN = 30    # degrees: gentler bends than this are not corners
MIN_GAP = 1.5     # a curve must turn around by at least this much before it gets its own extreme point
SHARE = 0.34     # a fillet never takes more than this share of an edge
NEAR = 1.5       # units: a corner this close to another contour's outline is where the two join
MARK = "Corners softened."
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}


def split(glyph):
    out, start = [], 0
    for end in glyph.endPtsOfContours:
        out.append(range(start, end + 1))
        start = end + 1
    return out


def on_edge(point, contours, own, flags_of):
    """True when the point lies on an edge of a different contour of the same glyph."""
    px, py = point
    for k, pts in enumerate(contours):
        if k == own:
            continue
        n = len(pts)
        for i in range(n):
            (ax, ay, aon), (bx, by, bon) = pts[i], pts[(i + 1) % n]
            if not (aon and bon):
                continue
            dx, dy = bx - ax, by - ay
            length2 = dx * dx + dy * dy
            if not length2:
                continue
            t = ((px - ax) * dx + (py - ay) * dy) / length2
            if 0.02 < t < 0.98 and math.hypot(px - (ax + t * dx), py - (ay + t * dy)) < 1.5:  # a serif's root, not a shared corner
                return True
    return False


def covered(point, contours, own):
    """True when the point lies inside a different contour of the same glyph, or within NEAR of its outline,
    curves included: a junction hidden in another stroke, like a cedilla's stub where it meets the hook. Rounding it
    only cut a notch where the two outlines meet (Serif Ç and ļ, Mono ş)."""
    px, py = point
    for k, pts in enumerate(contours):
        if k == own:
            continue
        poly = flatten(pts)
        hit = False
        for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
            if (ay > py) != (by > py) and px < ax + (bx - ax) * (py - ay) / (by - ay):
                hit = not hit
            dx, dy = bx - ax, by - ay
            length2 = dx * dx + dy * dy
            t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length2)) if length2 else 0.0
            if math.hypot(px - (ax + t * dx), py - (ay + t * dy)) < NEAR:
                return True
        if hit:
            return True
    return False


def flatten(pts):
    """A contour of (x, y, on) as a polygon, each quadratic curve cut into eight straight pieces."""
    n = len(pts)
    start = next((i for i in range(n) if pts[i][2]), None)
    if start is None:
        return [(x, y) for x, y, _ in pts]
    ring = pts[start:] + pts[:start]
    out, i = [], 0
    while i < n:
        x, y, on = ring[i]
        if on:
            out.append((x, y))
            i += 1
            continue
        a = out[-1]
        q = ring[(i + 1) % n]
        b = q[:2] if q[2] else ((x + q[0]) / 2, (y + q[1]) / 2)
        out += [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * x + t * t * b[0],
                 (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * y + t * t * b[1]) for t in (k / 8 for k in range(1, 9))]
        i += 2 if q[2] else 1
    return out


def find_corners(coords, flags, glyph):
    """Points to round, as (contour, index within contour), judged on one master."""
    contours = [[(*coords[i], flags[i] & 1) for i in idx] for idx in split(glyph)]
    found = []
    for k, pts in enumerate(contours):
        n = len(pts)
        for i, (x, y, on) in enumerate(pts):
            (px, py, pon), (nx, ny, non) = pts[i - 1], pts[(i + 1) % n]
            if not (on and pon and non):
                continue
            a, b = (px - x, py - y), (nx - x, ny - y)
            la, lb = math.hypot(*a), math.hypot(*b)
            if la < 2 * RADIUS * 0.5 or lb < 2 * RADIUS * 0.5:
                continue
            cos = (a[0] * b[0] + a[1] * b[1]) / (la * lb)
            if 180 - math.degrees(math.acos(max(-1, min(1, cos)))) < MIN_TURN:
                continue
            if on_edge((x, y), contours, k, flags) or covered((x, y), contours, k):
                continue
            found.append((k, i))
    return found


def round_corners(coords, flags, glyph, corners):
    """New coordinates, flags and contour ends, with a fillet at each chosen corner."""
    wanted = set(corners)
    out_coords, out_flags, ends = [], [], []
    for k, idx in enumerate(split(glyph)):
        pts = [(coords[i], flags[i] & 1) for i in idx]
        n = len(pts)
        for i, ((x, y), on) in enumerate(pts):
            if (k, i) not in wanted:
                out_coords.append((x, y))
                out_flags.append(flags[idx[i]])
                continue
            (px, py), _ = pts[i - 1]
            (nx, ny), _ = pts[(i + 1) % n]
            for tx, ty, kind in ((px, py, 1), (x, y, 0), (nx, ny, 1)):
                if kind == 0:
                    out_coords.append((x, y))
                    out_flags.append(0)  # the corner itself becomes the curve's control point
                else:
                    d = math.hypot(tx - x, ty - y)
                    r = min(RADIUS, d * SHARE)
                    out_coords.append((x + (tx - x) / d * r, y + (ty - y) / d * r) if d else (x, y))
                    out_flags.append(1)
        ends.append(len(out_coords) - 1)
    return out_coords, out_flags, ends


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def to_segments(pts):
    """A closed contour of (x, y, on) points as segments with explicit ends: ("L", p0, p1) or ("Q", p0, control, p1).

    TrueType leaves the on-curve point between two off-curve points implied. `implied[i]` marks segments whose far end
    is such a point, so it can be left implied again when the contour is written back."""
    n = len(pts)
    start = next((i for i, p in enumerate(pts) if p[2]), None)
    if start is None:
        return None
    ring = [pts[(start + k) % n] for k in range(1, n + 1)]  # ends back on the start point
    segs, cur, pending, implied = [], pts[start][:2], None, []
    for x, y, on in ring:
        if on:
            segs.append(("L", cur, (x, y)) if pending is None else ("Q", cur, pending, (x, y)))
            implied.append(False)
            cur, pending = (x, y), None
        elif pending is None:
            pending = (x, y)
        else:
            mid = lerp(pending, (x, y), 0.5)
            segs.append(("Q", cur, pending, mid))
            implied.append(True)
            cur, pending = mid, (x, y)
    return start, segs, implied


def extreme_axes(seg):
    """Axes (0 = x, 1 = y) along which a curve segment turns around before it ends, with the parameter t of each."""
    _, p0, c, p1 = seg
    out = {}
    for axis in (0, 1):
        denom = p0[axis] - 2 * c[axis] + p1[axis]
        if abs(denom) < 1e-9:
            continue
        t = (p0[axis] - c[axis]) / denom
        if 0.02 < t < 0.98:
            at = (1 - t) ** 2 * p0[axis] + 2 * (1 - t) * t * c[axis] + t * t * p1[axis]
            if min(abs(at - p0[axis]), abs(at - p1[axis])) >= MIN_GAP:
                out[axis] = t
    return out


def split_curve(seg, ts):
    """Cut a quadratic at each parameter in ts (ascending): the pieces together trace exactly the same curve."""
    _, p0, c, p1 = seg
    pieces, done = [], 0.0
    for t in ts:
        u = (t - done) / (1 - done)  # the cut, as a share of what is left
        a, b = lerp(p0, c, u), lerp(c, p1, u)
        mid = lerp(a, b, u)
        pieces.append(("Q", p0, a, mid))
        p0, c, done = mid, b, t
    pieces.append(("Q", p0, c, p1))
    return pieces


def extrema_plan(pts_by_contour):
    """Which curve segments need an on-curve point at their extremes, and where along them, judged on Regular:
    {(contour, segment): [t, ...]}. Every master is cut at Regular's t. Cut each at its own extreme, a curve turning
    round near one end in Regular but midway in Thin (Serif Italic k's foot bracket) was cut into pieces whose
    proportions differ between the masters, and the weights between kinked where the pieces met. Cut at the same t,
    every weight between draws the very curve it drew before."""
    plan = {}
    for k, pts in enumerate(pts_by_contour):
        built = to_segments(pts)
        if built is None:
            continue
        for i, seg in enumerate(built[1]):
            if seg[0] == "Q":
                found = extreme_axes(seg)
                if found:
                    ts = sorted(min(0.9, max(0.1, t)) for t in found.values())
                    if len(ts) == 2 and ts[1] - ts[0] < 0.05:
                        ts = [ts[0]]
                    plan[(k, i)] = ts
    return plan


def add_extrema(coords, flags, ends, plan):
    """Rewrite the contours with an on-curve point wherever the plan says a curve turns around."""
    out_coords, out_flags, out_ends, start = [], [], [], 0
    for k, end in enumerate(ends):
        pts = [(*coords[i], flags[i] & 1) for i in range(start, end + 1)]
        start = end + 1
        built = to_segments(pts)
        if built is None or not any(key[0] == k for key in plan):
            out_coords += [p[:2] for p in pts]
            out_flags += [p[2] for p in pts]
            out_ends.append(len(out_coords) - 1)
            continue
        first, segs, implied = built
        split = [(k, i) in plan for i in range(len(segs))]
        pieces = []
        for i, seg in enumerate(segs):
            if split[i]:
                pieces.append(split_curve(seg, plan[(k, i)]))
            else:
                pieces.append([seg])
        ring = []  # (point, on) in order, starting after the start point and ending on it
        for i, group in enumerate(pieces):
            for j, seg in enumerate(group):
                if seg[0] == "Q":
                    ring.append((seg[2], 0))
                last = j == len(group) - 1
                dropped = (last and implied[i] and not split[i] and not split[(i + 1) % len(segs)]
                           and seg[0] == "Q" and segs[(i + 1) % len(segs)][0] == "Q")
                if not dropped:
                    ring.append((seg[-1], 1))
        rotated = [(pts[first][:2], 1)] + ring[:-1]  # the last point written is the start again
        out_coords += [p for p, _ in rotated]
        out_flags += [on for _, on in rotated]
        out_ends.append(len(out_coords) - 1)
    return out_coords, out_flags, out_ends


def soften(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already softened: rebuild it first (bun run build)")
    glyf = font["glyf"]
    variable = "fvar" in font
    masters = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
               for key, w in WEIGHTS.items()} if variable else {"regular": glyf}
    gvar = font["gvar"] if variable else None
    count = 0
    for gname in font.getGlyphOrder():
        glyph = glyf[gname]
        if glyph.isComposite() or glyph.numberOfContours <= 0:
            continue
        regular = masters["regular"][gname]
        corners = find_corners(list(regular.coordinates), list(regular.flags), regular)
        rebuilt = {}
        for key, g in masters.items():
            c, f = list(g[gname].coordinates), list(g[gname].flags)
            ends = list(g[gname].endPtsOfContours)
            rebuilt[key] = round_corners(c, f, g[gname], corners) if corners else (c, f, ends)
        rc, rf, re_ = rebuilt["regular"]
        starts = [0, *[e + 1 for e in re_[:-1]]]
        plan = extrema_plan([[(*rc[i], rf[i] & 1) for i in range(a, b + 1)] for a, b in zip(starts, re_)])
        if plan:
            rebuilt = {key: add_extrema(*parts, plan) for key, parts in rebuilt.items()}
        elif not corners:
            continue
        coords, flags, ends = rebuilt["regular"]
        new = Glyph()
        new.numberOfContours = len(ends)
        new.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in coords])
        new.flags = bytearray(flags)
        new.endPtsOfContours = ends
        new.program = ttProgram.Program()
        new.program.fromBytecode(b"")
        new.recalcBounds(glyf)
        if glyph.flags and glyph.flags[0] & 0x40:
            new.flags[0] |= 0x40
        old = None
        if variable and gname in gvar.variations:  # read before the glyph changes: gvar counts its points
            old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        glyf[gname] = new
        if old is not None:
            variations = []
            for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
                pts = rebuilt[key][0]
                deltas = [(round(x) - round(x0), round(y) - round(y0)) for (x, y), (x0, y0) in zip(pts, coords)]
                phantom = old[axis].coordinates[-4:] if axis in old else [None] * 4
                variations.append(TupleVariation({"wght": axis}, deltas + list(phantom)))
            gvar.variations[gname] = variations
        count += 1
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    ttf = path
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    if not variable:
        woff2 = path.parent.parent / "webfonts" / "ComposeMono-Variable.woff2"
    for target, flavor in ((ttf, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {count} glyphs softened")


for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
    for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
        soften(path)
