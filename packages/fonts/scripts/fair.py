#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "numpy", "scipy"]
# ///
"""Make every curve of the finished Compose fonts flow: no hitch where one curve hands over to the next.

TrueType curves are chains of quadratic segments. The chain is always smooth in direction, but its bend can still
jump from gentle to tight within a few units, and the eye reads that jump as a kink or flat spot. For a chain of
quadratics, the bend is continuous at a join exactly when the two control points on either side of it sit the same
distance from the line through the join's own control points. This pass nudges control points (and the on-curve
joins between curves) until the bend changes evenly along every curve, in every letter and figure, at every weight.

What stays put: corners, line ends, extremes (so every top, bottom and side keeps its on-curve point and its
horizontal or vertical tangent), tiny fillets, and the direction at which a curve leaves a straight edge. Nothing
moves further than TOLERANCE units from where the earlier passes put it, so spacing, stress, apertures and serifs
are untouched. Run last, after soften.py (bun run build does all of them).

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place.
"""
import math
import sys
import unicodedata
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parent.parent
TOLERANCE = 7.0     # font units at 1000 per em: the furthest a point may move from where it was (Regular and up)
SHARE = 0.10        # a point may also move no more than this share of the weight's stroke thickness (Thin)
JUMP = 1.2         # a glyph is only worked on when one of its joins changes its bend by more than this (in x-heights)
BREAK = 12          # degrees: a bend sharper than this between neighbours is a corner, not a curve
TINY = 24           # curves shorter than this are fillets and stay as they are
FLAT = 3            # degrees: a tangent this close to horizontal or vertical marks an extreme
MARK = "Curves faired."
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}


def split(ends):
    out, start = [], 0
    for end in ends:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def stroke(glyph):
    """Side stroke thickness of the o in one master: how heavy it is."""
    c = glyph.coordinates
    widths = sorted(max(c[i][0] for i in r) - min(c[i][0] for i in r) for r in split(glyph.endPtsOfContours))
    return (widths[-1] - widths[0]) / 2


def direction_break(u, v):
    """Degrees between two direction vectors."""
    return abs(math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])))


class Contour:
    """One closed outline as a ring of points, with its implied on-curve points made explicit."""

    def __init__(self, pts):
        # pts: list of (x, y, on). Entry k of `full` is ("pt", index into pts) or ("mid", index, index).
        self.pts = pts
        n = len(pts)
        self.full = []
        for i in range(n):
            self.full.append(("pt", i))
            j = (i + 1) % n
            if not pts[i][2] and not pts[j][2]:
                self.full.append(("mid", i, j))
        start = next((k for k, e in enumerate(self.full) if e[0] == "pt" and pts[e[1]][2] or e[0] == "mid"), None)
        self.ok = start is not None
        if not self.ok:
            return
        self.full = self.full[start:] + self.full[:start]
        self.m = len(self.full)

    def positions(self, xy):
        """xy: (n, 2) array of the contour's points -> (m, 2) array of the ring with implied points filled in."""
        out = np.empty((self.m, 2))
        for k, e in enumerate(self.full):
            out[k] = xy[e[1]] if e[0] == "pt" else (xy[e[1]] + xy[e[2]]) / 2
        return out

    def is_on(self, k):
        e = self.full[k]
        return e[0] == "mid" or self.pts[e[1]][2]


def plan(contours_pts, xy):
    """Which points may move, and which joins to even out. Decided once on the Regular master."""
    movable = np.zeros(len(xy), bool)
    joins = []      # (contour, ring index of the join): the bend must match across it
    glue = []       # (contour, ring index): an on-curve join between curves that must stay smooth in direction
    hold = []       # (contour, ring index of an on-curve point kept, ring index of its off-curve neighbour)
    base = 0
    rings = []
    for pts in contours_pts:
        c = Contour(pts)
        rings.append((c, base))
        base += len(pts)
    for ci, (c, base) in enumerate(rings):
        if not c.ok:
            continue
        ring = c.positions(xy[base:base + len(c.pts)])
        m = c.m
        # segment lengths between consecutive on-curve ring entries
        on = [k for k in range(m) if c.is_on(k)]
        tiny = set()
        for a, b in zip(on, on[1:] + [on[0] + m]):
            chord = math.dist(ring[a % m], ring[b % m])
            if chord < TINY:
                tiny.update(k % m for k in range(a, b + 1))
        for k in range(m):
            e = c.full[k]
            if e[0] == "pt" and not c.pts[e[1]][2] and k not in tiny:
                movable[base + e[1]] = True
        for k in on:
            prev, nxt = ring[(k - 1) % m], ring[(k + 1) % m]
            here = ring[k]
            into, out = c.is_on((k - 1) % m), c.is_on((k + 1) % m)
            if into and out:
                continue  # between two straight edges
            u, v = (here[0] - prev[0], here[1] - prev[1]), (nxt[0] - here[0], nxt[1] - here[1])
            if not into and not out:
                if k in tiny or (k - 1) % m in tiny or (k + 1) % m in tiny:
                    continue
                if direction_break(u, v) > BREAK:
                    continue
                # a curve-to-curve join: movable unless it is an extreme
                extreme = min(abs(u[1]), abs(u[0])) < math.tan(math.radians(FLAT)) * max(abs(u[1]), abs(u[0]), 1e-9)
                e = c.full[k]
                if e[0] == "pt" and not extreme:
                    movable[base + e[1]] = True
                    glue.append((ci, k))
                joins.append((ci, k))
            else:
                # on-curve point between a line and a curve: keep its tangent
                hold.append((ci, k, (k + 1) % m if not out else (k - 1) % m))
        # implied joins (between two off-curve points) always join two curves
        for k in range(m):
            e = c.full[k]
            if e[0] == "mid" and k not in tiny and (k - 1) % m not in tiny and (k + 1) % m not in tiny:
                joins.append((ci, k))
        # extremes and kept points: hold their tangent
        for k in on:
            e = c.full[k]
            if e[0] == "pt" and not movable[base + e[1]] and not c.is_on((k - 1) % m) and not c.is_on((k + 1) % m):
                if (ci, k, (k + 1) % m) not in hold:
                    hold += [(ci, k, (k + 1) % m), (ci, k, (k - 1) % m)]
    return rings, movable, joins, glue, hold


def kappa(a, c, b):
    """Signed bend of the quadratic a-c-b at its end b (the same at both ends up to the handle length)."""
    return 0.5 * ((b[..., 0] - c[..., 0]) * (a[..., 1] - c[..., 1]) - (b[..., 1] - c[..., 1]) * (a[..., 0] - c[..., 0]))


def compile_plan(rings, joins, glue, hold, n_points):
    """Turn the plan into index arrays, so one master's fit is a few numpy operations per step."""
    offset, total = [], 0
    for c, _ in rings:
        offset.append(total)
        total += c.m if c.ok else 0
    lin = np.zeros((total, n_points))          # ring positions = lin @ points (implied points are midpoints)
    for (c, base), off in zip(rings, offset):
        if not c.ok:
            continue
        for k, e in enumerate(c.full):
            if e[0] == "pt":
                lin[off + k, base + e[1]] = 1
            else:
                lin[off + k, base + e[1]] = lin[off + k, base + e[2]] = 0.5

    def at(ci, k):
        return offset[ci] + k % rings[ci][0].m

    jr = np.array([[at(ci, k + d) for d in (-2, -1, 0, 1, 2)] for ci, k in joins], int).reshape(-1, 5)
    hr = np.array([[at(ci, k), at(ci, nb)] for ci, k, nb in hold], int).reshape(-1, 2)
    gr = np.array([[at(ci, k - 1), at(ci, k), at(ci, k + 1)] for ci, k in glue], int).reshape(-1, 3)
    return lin, jr, hr, gr


def fair_master(compiled, movable, start, scale, reference, tol):
    """Move the movable points of one master. `start` is its (n, 2) points; `reference` its starting ring."""
    lin, jr, hr, gr = compiled
    idx = np.flatnonzero(movable)
    if not len(idx) or not len(jr):
        return start
    hold_dir = reference[hr[:, 1]] - reference[hr[:, 0]] if len(hr) else None

    def cross(u, v):
        return u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]

    def bend(r, jr):
        """Signed bend just before and just after each join, normalised by the x-height: (n, 2)."""
        before, cin, join, cout, after = (r[jr[:, i]] for i in range(5))
        hin, hout = np.maximum(np.linalg.norm(join - cin, axis=1), 1e-6), np.maximum(np.linalg.norm(cout - join, axis=1), 1e-6)
        return np.stack([0.5 * cross(join - cin, before - cin) / hin ** 3,
                         0.5 * cross(after - cout, join - cout) / hout ** 3], axis=1)

    def residuals(vec):
        xy = start.copy()
        xy[idx] = vec.reshape(-1, 2)
        r = lin @ xy
        before, cin, join, cout, after = (r[jr[:, i]] for i in range(5))
        hin, hout = np.maximum(np.linalg.norm(join - cin, axis=1), 1e-6), np.maximum(np.linalg.norm(cout - join, axis=1), 1e-6)
        k1 = 0.5 * cross(join - cin, before - cin) / hin ** 3
        k2 = 0.5 * cross(after - cout, join - cout) / hout ** 3
        flipped = np.maximum(0, -bend0 * np.stack([k1, k2], axis=1)) * scale * 8   # a bend must not reverse direction
        parts = [(k2 - k1) * scale / (1 + 0.25 * np.abs(k1 + k2) * scale), flipped.ravel(), (xy[idx] - start[idx]).ravel() / tol]
        if len(hr):
            u = r[hr[:, 1]] - r[hr[:, 0]]
            parts.append(40 * cross(u, hold_dir) / np.maximum(np.linalg.norm(u, axis=1) * np.linalg.norm(hold_dir, axis=1), 1e-9))
        if len(gr):
            u, v = r[gr[:, 1]] - r[gr[:, 0]], r[gr[:, 2]] - r[gr[:, 1]]
            parts.append(40 * cross(u, v) / np.maximum(np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1), 1e-9))
        return np.concatenate(parts)

    bend0 = np.sign(bend(reference, jr))
    result = least_squares(residuals, start[idx].ravel(), loss="soft_l1", f_scale=1.0, max_nfev=60, x_scale=10.0)
    out = start.copy()
    out[idx] = result.x.reshape(-1, 2)
    return out


def work(job):
    """One glyph: {master: (coords, flags, ends)} -> {master: new coords}, or None when nothing changes."""
    name, masters, scale, heft = job
    coords, flags, ends = masters["regular"]
    contours = [[(coords[i][0], coords[i][1], flags[i] & 1) for i in c] for c in split(ends)]
    xy = np.array(coords, float)
    rings, movable, joins, glue, hold = plan(contours, xy)
    if not movable.any() or not joins:
        return name, None
    compiled = compile_plan(rings, joins, glue, hold, len(xy))
    lin, jr = compiled[0], compiled[1]
    r0 = lin @ xy
    before, cin, join, cout, after = (r0[jr[:, i]] for i in range(5))
    cr = lambda u, v: u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    k1 = 0.5 * cr(join - cin, before - cin) / np.maximum(np.linalg.norm(join - cin, axis=1), 1e-6) ** 3
    k2 = 0.5 * cr(after - cout, join - cout) / np.maximum(np.linalg.norm(cout - join, axis=1), 1e-6) ** 3
    jump = np.abs(k2 - k1) * scale / (1 + 0.25 * np.abs(k1 + k2) * scale)
    bad = jr[jump > JUMP]
    if not len(bad):
        return name, None  # every curve in this glyph already flows
    out = {}
    for key, (c, f, e) in masters.items():
        start = np.array(c, float)
        tol = min(TOLERANCE, SHARE * heft[key])
        out[key] = fair_master(compiled, movable, start, scale, compiled[0] @ start, tol)
    return name, {k: [(float(x), float(y)) for x, y in v] for k, v in out.items()}


def fair(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already faired: rebuild it first (bun run build)")
    glyf = font["glyf"]
    variable = "fvar" in font
    masters = {key: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
               for key, w in WEIGHTS.items()} if variable else {"regular": glyf}
    gvar = font["gvar"] if variable else None
    cmap = font.getBestCmap()
    scale = float(glyf[cmap[ord("x")]].yMax)
    heft = {key: stroke(m[cmap[ord("o")]]) for key, m in masters.items()}
    jobs = []
    kind = {n: unicodedata.category(chr(cp)) for cp, n in cmap.items()}
    for gname in font.getGlyphOrder():
        g = glyf[gname]
        if g.isComposite() or g.numberOfContours <= 0:
            continue
        if kind.get(gname, "Ll")[0] not in "LN" or kind.get(gname) == "Lm":
            continue  # accents, marks and punctuation keep the shapes they were drawn with
        parts = {key: ([(float(x), float(y)) for x, y in m[gname].coordinates], list(m[gname].flags),
                       list(m[gname].endPtsOfContours)) for key, m in masters.items()}
        jobs.append((gname, parts, scale, heft))
    count = 0
    with Pool() as pool:
        for gname, fitted in pool.imap_unordered(work, jobs, chunksize=8):
            if fitted is None:
                continue
            glyph = glyf[gname]
            old = None
            if variable and gname in gvar.variations:
                old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
            regular = [(round(x), round(y)) for x, y in fitted["regular"]]
            glyph.coordinates = GlyphCoordinates(regular)
            glyph.recalcBounds(glyf)
            if old is not None:
                variations = []
                for key, axis in (("thin", (-1.0, -1.0, 0.0)), ("black", (0.0, 1.0, 1.0))):
                    deltas = [(round(x) - rx, round(y) - ry) for (x, y), (rx, ry) in zip(fitted[key], regular)]
                    phantom = old[axis].coordinates[-4:] if axis in old else [None] * 4
                    variations.append(TupleVariation({"wght": axis}, deltas + list(phantom)))
                gvar.variations[gname] = variations
            count += 1
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    if not variable:
        woff2 = path.parent.parent / "webfonts" / "ComposeMono-Variable.woff2"
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {count} glyphs faired")


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            fair(path)
