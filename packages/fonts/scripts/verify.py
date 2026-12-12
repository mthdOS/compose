#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "numpy", "skia-pathops==0.9.2"]
# ///
"""Check that every glyph's outline is sound at every weight, not only at the weights a proof happens to show.

Only the weight axis moves outlines (optical size changes spacing, not shapes), and this build has three masters:
Thin, Regular and Black. Between two neighbouring masters each point moves in a straight line, P(t) = P0 + t (P1 - P0)
for t from 0 to 1. Every test below is a sign of a product of such points, so it is a polynomial in t of degree two
at most. Its roots are the only weights where the answer can change, and testing once between each pair of roots
settles the whole range exactly. Curves are flattened at fixed places along them, which also move in straight
lines, to within FLAT units.

  direction  A contour keeps its winding direction: its signed area never passes through zero.
  crossing   A contour never crosses itself.
  hook       No curve runs past its end point and turns back into it, nor starts out backwards.
  smooth     A point the Regular master draws smooth stays smooth at every weight: its handles stay in line.
  jog        Where two overlapping pieces meet on the merged outline (an arm or a serif over a stroke), the outline
             does not step: it does not turn one way at the join and back the other way within JOG units. Ticks,
             slivers and knobs all show as such a step. The merged outline is checked at both masters, at every
             weight where a point of one piece crosses an edge of another (where the merged outline can change),
             and halfway between each of those.

Glyphs are checked after their components are placed, so accented letters are covered. Prints every failure and
exits 1 if there is any. `--only Serif,SerifIt` limits the families, `--glyphs ux` the glyphs."""
import argparse
import math
import sys
from pathlib import Path

import numpy as np
import pathops
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = {
    "Sans": "fonts/ComposeSans/variable/ComposeSans[opsz,wght].ttf",
    "SansIt": "fonts/ComposeSans/variable/ComposeSans-Italic[opsz,wght].ttf",
    "Serif": "fonts/ComposeSerif/variable/ComposeSerif[opsz,wght].ttf",
    "SerifIt": "fonts/ComposeSerif/variable/ComposeSerif-Italic[opsz,wght].ttf",
    "Mono": "fonts/ComposeMono/variable/ComposeMono.ttf",
}
MASTERS = (100, 400, 950)
FLAT = 0.1        # units: a flattened curve stays this close to the curve
TINY = 1e-6
SMOOTH = 3.0      # degrees: a Regular point that turns less than this is drawn smooth
HITCH = 45.0      # degrees: a master turning a smooth point by more than this draws a corner there on purpose
JOG = 12.0        # units along the merged outline
TURN = 20.0       # degrees: turns smaller than this are not a step
DEEP = 1.0        # units: a step shallower than this is below what whole-unit coordinates can draw
GRID = 0.02       # share of the way between two masters: where pieces overlap, steps are looked for this often
OWN = 4           # edges this many either side of a vertex are its own curve, not an edge it can fold over


# ---------------------------------------------------------------- outlines as moving points

def contours(glyf, name):
    """[(coords, on-curve flags)] for each contour, with components placed."""
    coords, ends, flags = glyf[name].getCoordinates(glyf)
    out, start = [], 0
    for end in ends:
        out.append((np.array(coords[start:end + 1], float), np.array([f & 1 for f in flags[start:end + 1]], bool)))
        start = end + 1
    return out


def segments(pts, on):
    """The contour as quadratic pieces (start, control or None, end), with the implied on-curve points made
    explicit. Works on any stack of masters: pts has shape (masters, n, 2)."""
    n = len(on)
    first = next((i for i in range(n) if on[i]), None)
    if first is None:  # all off-curve: start between the first two
        start = (pts[:, 0] + pts[:, 1]) / 2
        order, cur = list(range(n)) + [0], start
    else:
        order, cur = [(first + k) % n for k in range(1, n + 1)], pts[:, first]
    out, control = [], None
    for i in order:
        if on[i]:
            out.append((cur, control, pts[:, i]))
            cur, control = pts[:, i], None
        else:
            if control is not None:
                mid = (control + pts[:, i]) / 2
                out.append((cur, control, mid))
                cur = mid
            control = pts[:, i]
    if control is not None:
        out.append((cur, control, out[0][0] if first is None else pts[:, first]))
    return out


def flatten(segs):
    """Vertices along the contour at fixed curve parameters, for each master: shape (masters, m, 2)."""
    verts = []
    for s, c, p in segs:
        if c is None:
            verts.append(s[:, None])
            continue
        bend = np.linalg.norm(s - 2 * c + p, axis=-1).max() / 4
        k = max(1, math.ceil(math.sqrt(bend / FLAT)))
        u = np.arange(k)[None, :, None] / k
        verts.append((1 - u) ** 2 * s[:, None] + 2 * (1 - u) * u * c[:, None] + u ** 2 * p[:, None])
    return np.concatenate(verts, axis=1)


# ---------------------------------------------------------------- polynomials in t

def quad(f0, fh, f1):
    """Coefficients (a, b, c) of the quadratic through its values at t = 0, 1/2, 1."""
    return 2 * f0 - 4 * fh + 2 * f1, -3 * f0 + 4 * fh - f1, f0


def roots(a, b, c):
    """Real roots in (0, 1) of a t^2 + b t + c, row by row: shape (k, 2), NaN where there is none."""
    a, b, c = np.broadcast_arrays(a, b, c)
    out = np.full(a.shape + (2,), np.nan)
    with np.errstate(all="ignore"):
        lin = np.abs(a) < TINY * (np.abs(b) + np.abs(c) + 1)
        r = -c / b
        out[..., 0] = np.where(lin & (np.abs(b) > TINY), r, out[..., 0])
        disc = b * b - 4 * a * c
        sq = np.sqrt(np.where(disc >= 0, disc, np.nan))
        r1, r2 = (-b - sq) / (2 * a), (-b + sq) / (2 * a)
        out[..., 0] = np.where(~lin, r1, out[..., 0])
        out[..., 1] = np.where(~lin, r2, out[..., 1])
    out[(out <= 0) | (out >= 1)] = np.nan
    return out


def at(p0, p1, t):
    return p0 + (p1 - p0) * t[..., None]


def orient(a, b, c):
    return (b[..., 0] - a[..., 0]) * (c[..., 1] - a[..., 1]) - (b[..., 1] - a[..., 1]) * (c[..., 0] - a[..., 0])


def critical(*polys):
    """The weights worth testing for a set of quadratics: the midpoints between consecutive roots, with 0 and 1.
    polys: (a, b, c) each shape (k,). Returns shape (k, m)."""
    ts = [np.zeros_like(polys[0][0]), np.ones_like(polys[0][0])]
    for a, b, c in polys:
        r = roots(a, b, c)
        ts += [r[..., 0], r[..., 1]]
    t = np.sort(np.stack(ts, -1), -1)
    t = np.where(np.isnan(t), 1.0, t)
    mids = (t[..., 1:] + t[..., :-1]) / 2
    return np.concatenate([t[..., :1], mids, t[..., -1:]], -1)


# ---------------------------------------------------------------- checks on one contour

def direction(v0, v1):
    """Weights where a contour's signed area is zero (it turns inside out)."""
    def area(v):
        return 0.5 * np.sum(v[:, 0] * np.roll(v[:, 1], -1) - np.roll(v[:, 0], -1) * v[:, 1])
    a0, a1, ah = area(v0), area(v1), area((v0 + v1) / 2)
    if a0 * a1 <= 0:
        return [0.0 if a0 == 0 else 1.0]
    r = roots(*[np.array([x]) for x in quad(a0, ah, a1)])[0]
    return [float(x) for x in r if not np.isnan(x)]


def crossing(v0, v1):
    """Weights where a contour crosses itself: [(t, x, y)]."""
    m = len(v0)
    if m < 4:
        return []
    a0, b0 = v0, np.roll(v0, -1, 0)
    a1, b1 = v1, np.roll(v1, -1, 0)
    lo = np.minimum.reduce([a0, b0, a1, b1])
    hi = np.maximum.reduce([a0, b0, a1, b1])
    i, j = np.triu_indices(m, 2)
    keep = (j - i < m - 1)
    i, j = i[keep], j[keep]
    hit = np.all(lo[i] <= hi[j], -1) & np.all(lo[j] <= hi[i], -1)
    i, j = i[hit], j[hit]
    if not len(i):
        return []
    P, Q, R, S = (a0[i], a1[i]), (b0[i], b1[i]), (a0[j], a1[j]), (b0[j], b1[j])

    def o(x, y, z):
        f = [orient(at(*x, np.full(len(i), t)), at(*y, np.full(len(i), t)), at(*z, np.full(len(i), t)))
             for t in (0.0, 0.5, 1.0)]
        return quad(*f)

    polys = [o(P, Q, R), o(P, Q, S), o(R, S, P), o(R, S, Q)]
    T = critical(*polys)
    hits = []
    for col in range(T.shape[1]):
        t = T[:, col]
        p, q, r, s = at(*P, t), at(*Q, t), at(*R, t), at(*S, t)
        d1, d2, d3, d4 = orient(p, q, r), orient(p, q, s), orient(r, s, p), orient(r, s, q)
        scale = 1e-9 * (np.linalg.norm(q - p, axis=-1) * np.linalg.norm(s - r, axis=-1) + 1)
        bad = (d1 * d2 < -scale ** 2) & (d3 * d4 < -scale ** 2)
        for k in np.nonzero(bad)[0]:
            hits.append((float(t[k]), *map(float, p[k])))
    return hits


def hook(segs):
    """Weights where a curve starts out backwards or runs past its end point: [(t, x, y)]."""
    out = []
    for s, c, p in segs:
        if c is None:
            continue
        for a, b in ((c - s, p - s), (p - c, p - s)):  # start tangent and end tangent against the chord
            if np.linalg.norm(b, axis=-1).min() < 8 or np.linalg.norm(a, axis=-1).min() < 0.5:
                continue
            f = [float(np.dot(*(x[0] + (x[1] - x[0]) * t for x in (a, b)))) for t in (0.0, 0.5, 1.0)]
            ts = critical(tuple(np.array([v]) for v in quad(*f)))[0]
            for t in ts:
                aa, bb = a[0] + (a[1] - a[0]) * t, b[0] + (b[1] - b[0]) * t
                if np.dot(aa, bb) < -1e-6 * np.linalg.norm(aa) * np.linalg.norm(bb):
                    where = p[0] + (p[1] - p[0]) * t
                    out.append((float(t), *map(float, where)))
                    break
    return out


def smooth(pts, on, regular):
    """Points smooth at Regular that bend where they should not: [(t, x, y, degrees)].
    pts: (2, n, 2) for this pair of masters; regular: (n, 2).

    A master may draw a real corner where Regular runs smooth (the base's Black e closes its eye with a corner under
    the bar); more than HITCH is such a corner, and the weights between turn into it gradually. What fails is a
    master bending such a point by less than that, a hitch in what is drawn as one curve, or a weight between the
    masters bending more than both of them, a fold that only the blend makes."""
    n = len(on)
    out = []
    ts = np.linspace(0, 1, 9)
    for i in range(n):
        if not on[i]:
            continue
        a, b = (i - 1) % n, (i + 1) % n
        if on[a] and on[b]:
            continue  # a corner between two straight edges is never smooth
        u, v = regular[i] - regular[a], regular[b] - regular[i]
        if np.linalg.norm(u) < 1 or np.linalg.norm(v) < 1 or angle(u, v) > SMOOTH:
            continue
        bends, most = [], []  # the least and the most each weight can bend there, given whole-unit coordinates
        for t in ts:
            p = pts[0] + (pts[1] - pts[0]) * t
            u, v = p[i] - p[a], p[b] - p[i]
            short = min(np.linalg.norm(u), np.linalg.norm(v))
            slack = math.degrees(math.atan(1.0 / short)) if short >= 1 else 180.0
            bends.append(max(0.0, angle(u, v) - slack))
            most.append(angle(u, v) + slack)
        worst = None
        for k in (0, len(ts) - 1):
            if SMOOTH < bends[k] <= HITCH:
                worst = (bends[k], ts[k])  # a master's hitch
        # a fold: some weight between surely bends more than either master could (a master's corner drawn with a
        # stub of a handle, like Sans Italic two.numr's at Black, may bend far more than its rounded value shows)
        k = int(np.argmax(bends))
        if bends[k] > max(most[0], most[-1]) + SMOOTH:
            worst = (bends[k], ts[k])
        if worst:
            p = pts[0] + (pts[1] - pts[0]) * worst[1]
            out.append((float(worst[1]), *map(float, p[i]), round(worst[0], 1)))
    return out


def angle(u, v):
    return abs(math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])))


# ---------------------------------------------------------------- the merged outline

def events(polys0, polys1):
    """Weights where a vertex of a piece crosses an edge, where the merged outline can change. The edge may be the
    piece's own, away from the vertex: a corner that folds over its own edge between two samples (Serif a's
    terminal around weight 928) changes the merged outline as surely as two pieces meeting."""
    ts = set()
    for bi in range(len(polys0)):
        for ai in range(len(polys0)):
            v0, v1 = polys0[bi], polys1[bi]
            e0, e1 = polys0[ai], polys1[ai]
            lo = np.minimum(np.minimum(e0, np.roll(e0, -1, 0)), np.minimum(e1, np.roll(e1, -1, 0)))
            hi = np.maximum(np.maximum(e0, np.roll(e0, -1, 0)), np.maximum(e1, np.roll(e1, -1, 0)))
            vlo, vhi = np.minimum(v0, v1), np.maximum(v0, v1)
            near = np.all(vlo[:, None] <= hi[None] + 1, -1) & np.all(vhi[:, None] >= lo[None] - 1, -1)
            if ai == bi:  # not the edges next to the vertex: a curve's flattened run is nearly straight there
                count = len(v0)
                ring = np.arange(count)
                for off in range(-OWN, OWN):
                    near[ring, (ring + off) % count] = False
            vi, ei = np.nonzero(near)
            if not len(vi):
                continue
            A, B = (e0[ei], e1[ei]), (np.roll(e0, -1, 0)[ei], np.roll(e1, -1, 0)[ei])
            V = (v0[vi], v1[vi])
            f = [orient(at(*A, np.full(len(vi), t)), at(*B, np.full(len(vi), t)), at(*V, np.full(len(vi), t)))
                 for t in (0.0, 0.5, 1.0)]
            flush = (np.abs(f[0]) < TINY) & (np.abs(f[1]) < TINY) & (np.abs(f[2]) < TINY)
            r = roots(*quad(*f))[~flush]
            ts.update(np.round(r[~np.isnan(r)], 3).tolist())
    return sorted(ts)


def merged(polys):
    path = pathops.Path()
    pen = path.getPen()
    for poly in polys:
        pen.moveTo(tuple(poly[0]))
        for q in poly[1:]:
            pen.lineTo(tuple(q))
        pen.closePath()
    path.simplify(fix_winding=True)
    out = []
    for contour in path.contours:
        pts = [pt for _, seg in contour.segments for pt in seg]
        if len(pts) >= 3:
            out.append(np.array(pts, float))
    return out


def jogs(polys, tell=False):
    """Steps on the merged outline where one piece hands over to another: [(x, y, degrees)]. The hand-overs are the
    points the merge adds, where two pieces' edges cross. With tell, also whether there were any hand-overs."""
    known = {(round(x, 2), round(y, 2)) for poly in polys for x, y in poly}
    out = []
    joined = False
    for c in merged(polys):
        joins = [i for i, (x, y) in enumerate(c) if (round(x, 2), round(y, 2)) not in known]
        if not joins:
            continue
        joined = True
        seg = np.linalg.norm(np.roll(c, -1, 0) - c, axis=1)
        total = seg.sum()
        s = np.concatenate([[0], np.cumsum(seg)])
        n = max(8, int(total / 0.5))
        u = np.linspace(0, total, n, endpoint=False)
        k = np.searchsorted(s, u, side="right") - 1
        f = (u - s[k]) / np.maximum(seg[k], TINY)
        p = c[k] + (np.roll(c, -1, 0)[k] - c[k]) * f[:, None]
        step = 4  # signed turn over a 2-unit base, so straight runs read zero
        d0, d1 = p - np.roll(p, step, 0), np.roll(p, -step, 0) - p
        turn = np.degrees(np.arctan2(d0[:, 0] * d1[:, 1] - d0[:, 1] * d1[:, 0], (d0 * d1).sum(1)))
        w = int(JOG / 0.5)
        for j in joins:
            i = int(round(s[j] / total * n)) % n
            here = turn[(i + np.arange(-step, step + 1)) % n]
            t0 = here[np.abs(here).argmax()]
            if abs(t0) < TURN:
                continue
            around = turn[(i + np.concatenate([np.arange(-w, -2 * step), np.arange(2 * step, w)])) % n]
            offs = np.concatenate([np.arange(-w, -2 * step), np.arange(2 * step, w)])
            mask = np.sign(around) == -np.sign(t0)
            back = around[mask]
            if not len(back) or np.abs(back).max() < TURN:
                continue
            # how far the outline strays from a straight line across the step: under DEEP, whole-unit coordinates
            # cannot draw it (Serif Italic n's bracket stood 0.4 units proud of its stem at one weight)
            far = offs[mask][np.abs(back).argmax()]
            run = p[(i + np.arange(min(0, far) - 2 * step, max(0, far) + 2 * step + 1)) % n]
            chord = run[-1] - run[0]
            depth = np.abs(chord[0] * (run[:, 1] - run[0, 1]) - chord[1] * (run[:, 0] - run[0, 0])).max()
            if depth / max(float(np.linalg.norm(chord)), TINY) >= DEEP:
                out.append((*map(float, c[j]), round(float(t0), 1)))
    return (out, joined) if tell else out


# ---------------------------------------------------------------- driver

def faults(shapes, pairs):
    """Every failure in one glyph. shapes: for each master, [(coords, on-curve flags)] per contour; pairs: the
    neighbouring masters, as indexes into shapes. Returns [(check, pair, t, x, y, note)]. Also used by
    harmonize.py, which keeps a repair only if it leaves fewer of these."""
    out = []
    reg = shapes[len(shapes) // 2]
    for pair in pairs:
        flat0, flat1 = [], []
        for ci in range(len(reg)):
            pts = np.stack([shapes[pair[0]][ci][0], shapes[pair[1]][ci][0]])
            on = reg[ci][1]
            segs = segments(pts, on)
            v = flatten(segs)
            flat0.append(v[0])
            flat1.append(v[1])
            for t in direction(v[0], v[1]):
                out.append(("direction", pair, t, 0.0, 0.0, ""))
            for t, x, y in crossing(v[0], v[1])[:1]:
                out.append(("crossing", pair, t, x, y, ""))
            for t, x, y in hook(segs)[:1]:
                out.append(("hook", pair, t, x, y, ""))
            for t, x, y, deg in smooth(pts, on, reg[ci][0])[:1]:
                out.append(("smooth", pair, t, x, y, f"{deg}°"))
        ts = [0.0, 1.0] + events(flat0, flat1)
        ts = sorted(set(ts + [(a + b) / 2 for a, b in zip(sorted(ts), sorted(ts)[1:])]))
        seen = set()
        overlaps = False
        for t in ts:
            polys = [a + (b - a) * t for a, b in zip(flat0, flat1)]
            found, joined = jogs(polys, True)
            overlaps |= joined
            for x, y, deg in found:
                key = (round(x / 10), round(y / 10))
                if key not in seen:
                    seen.add(key)
                    out.append(("jog", pair, t, x, y, f"{deg}°"))
        # a step can come and go between two of those weights without any point crossing an edge: where pieces
        # overlap at all, every GRID of the way is checked too (Sans Italic u stepped at 668 and passed, while ù,
        # whose grave added weights to the list, failed)
        for t in np.arange(GRID, 1, GRID) if overlaps else ():
            polys = [a + (b - a) * t for a, b in zip(flat0, flat1)]
            for x, y, deg in jogs(polys):
                key = (round(x / 10), round(y / 10))
                if key not in seen:
                    seen.add(key)
                    out.append(("jog", pair, float(t), x, y, f"{deg}°"))
    return out


def check(label, path, glyphs=None):
    font = TTFont(path)
    variable = "fvar" in font
    if variable:
        masters = [instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"] for w in MASTERS]
        pairs = [(0, 1), (1, 2)]
    else:
        masters, pairs = [font["glyf"]], [(0, 0)]
    cmap = font.getBestCmap()
    names = font.getGlyphOrder()
    if glyphs:
        names = [cmap[ord(ch)] for ch in glyphs if ord(ch) in cmap]
    reverse = {}
    for code, name in sorted(cmap.items(), reverse=True):
        reverse[name] = chr(code)
    failures = []

    def weight(pair, t):
        if not variable:
            return 400
        a, b = MASTERS[pair[0]], MASTERS[pair[1]]
        return round(a + (b - a) * t)

    for name in names:
        if masters[0][name].numberOfContours == 0:
            continue
        shapes = [contours(m, name) for m in masters]
        label_of = reverse.get(name, name)
        for kind, pair, t, x, y, note in faults(shapes, pairs):
            failures.append((kind, label_of, weight(pair, t), round(x), round(y), note))
    return failures


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--only", help="families, e.g. Serif,SerifIt")
    ap.add_argument("--glyphs", help="characters to check")
    args = ap.parse_args()
    total = 0
    for label, rel in FONTS.items():
        if args.only and label not in args.only.split(","):
            continue
        failures = check(label, ROOT / rel, args.glyphs)
        total += len(failures)
        kinds = {}
        for f in failures:
            kinds[f[0]] = kinds.get(f[0], 0) + 1
        print(f"{label}: {len(failures)} failures" + (f" ({', '.join(f'{v} {k}' for k, v in kinds.items())})" if kinds else ""))
        for kind, glyph, w, x, y, note in failures:
            print(f"  {kind:9} {glyph:6} wght {w:4}  at {x},{y} {note}")
        sys.stdout.flush()
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
