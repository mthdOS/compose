"""Keep smooth curves smooth at every weight, not only at the masters.

A point where a curve runs through without a corner is smooth in each master when its two neighbours line up with
it. Between masters the outline is a mix of them, and the mix only stays smooth if the masters split that line in
the same proportion: if Regular puts the point near one neighbour and Black puts it in the middle, the weights in
between fold a corner there. Harmonising, as type designers call it, gives every master the same proportion:

  * the point slides along the line through its two neighbours to the proportion the masters share on average.
    Its neighbours stay where they are, so no other point's tangent changes, and between two control points the
    curves keep their shape exactly.
  * beside a straight edge the point moves no more than half its shorter side, so the curve changes little.

Only points whose direction differs between masters are touched: where every master runs the same way the mix is
smooth whatever the proportions. First, a handle that Thin or Black points the opposite way from Regular is turned back
(see unflip), and any contour that crosses itself in a master has the corner that caused it pushed back out (see
uncross). Then, where a curve runs smoothly through a point in Regular but bends there in Thin or Black, that master's
handles are lined up (Serif Italic d and u bent where the stem meets the tail). Mono has one weight and no masters; there
the pass lines up the two handles at any point where a curve turns slightly.

A change stays only if soundness.py finds less wrong with the glyph afterwards, or as little, and mask.py no more bends and
crooked edges in its masters.

Run after accents.py and before bearings.py (bun run build does all of them). Rewrites all three families in place.
"""
import math
import sys
from itertools import product
from multiprocessing import Pool

import numpy as np
import pathops
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib import mask
from tools.lib import soundness
from tools.lib.fonts import ROOT, font_paths, save

WEIGHTS = {"thin": 100, "regular": 400, "black": 950}
ROUNDS = 3         # most times a glyph with faults left goes through the repairs again
AXES = {"thin": (-1.0, -1.0, 0.0), "black": (0.0, 1.0, 1.0)}
SMOOTH = 3.0      # degrees: a point that turns more than this (beyond what whole-unit coordinates explain) is a corner
KINK = 25.0       # degrees: in Mono's one weight, a turn up to this between two handles is a hitch, not a corner
HITCH = 45.0      # degrees: where Regular runs smooth, another master's bend up to this is a hitch to line up
STUB_SHOWS = 4.0  # units: a handle shorter than this makes no corner anyone sees, whatever way it turns
ROUND_BACK = 0.6  # a corner round redrawn where a master collapsed it ends this share of its run down the edge
SETTLE = 30.0     # units: how near a bend a point has to be for settle to try it
SAME_WAY = 1.0    # degrees: masters that agree this closely on direction mix smoothly whatever their proportions
LEAST_SHARE = 0.5  # beside a straight edge, a point moves no more than this share of its shorter side
MARK = "Curves harmonised."


def split(glyph):
    out, start = [], 0
    for end in glyph.endPtsOfContours:
        out.append(list(range(start, end + 1)))
        start = end + 1
    return out


def angle(u, v):
    return abs(math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])))


def smooth(p, a, b):
    u, v = (p[0] - a[0], p[1] - a[1]), (b[0] - p[0], b[1] - p[1])
    lu, lv = math.hypot(*u), math.hypot(*v)
    if lu < 1 or lv < 1:
        return False
    slack = math.degrees(math.atan(0.71 / lu) + math.atan(0.71 / lv))
    return angle(u, v) <= SMOOTH + slack


def align(point, before, after, flags_before, flags_after):
    """Handles through `point` lined up: (new before, new after). A straight side keeps its direction and the handle
    on the other side follows it; between two handles both take their mean direction, weighted by length, so a
    stub of a handle turns to meet a long one rather than the other way round. Lengths stay."""
    u, v = (point[0] - before[0], point[1] - before[1]), (after[0] - point[0], after[1] - point[1])
    lu, lv = math.hypot(*u), math.hypot(*v)
    if flags_before & 1:
        d = (u[0] / lu, u[1] / lu)
    elif flags_after & 1:
        d = (v[0] / lv, v[1] / lv)
    else:
        d = (u[0] + v[0], u[1] + v[1])
        if not math.hypot(*d):  # the two handles lie on one another: no direction is meant
            return before, after
        d = (d[0] / math.hypot(*d), d[1] / math.hypot(*d))
    new_before = before if flags_before & 1 else (point[0] - d[0] * lu, point[1] - d[1] * lu)
    new_after = after if flags_after & 1 else (point[0] + d[0] * lv, point[1] + d[1] * lv)
    return new_before, new_after


REACH = 40.0      # units: the furthest uncross moves a corner
MARGIN = 8.0      # units: a corner pushed back out of a crossing keeps this much ink between it and the other edge


def flatten(coords, flags, idx):
    """A contour as a closed polyline [(x, y)] and, for each vertex, the point number it was drawn from."""
    pts, owner = [], []
    n = len(idx)
    start = next(k for k in range(n) if flags[idx[k]] & 1)
    order = [idx[(start + k) % n] for k in range(n)] + [idx[start]]
    cur = coords[order[0]]
    pts.append(cur)
    owner.append(order[0])
    k = 1
    while k < len(order):
        i = order[k]
        if flags[i] & 1:
            cur = coords[i]
            pts.append(cur)
            owner.append(i)
            k += 1
            continue
        nxt = order[k + 1]
        end = coords[nxt] if flags[nxt] & 1 else ((coords[i][0] + coords[nxt][0]) / 2, (coords[i][1] + coords[nxt][1]) / 2)
        c = coords[i]
        for t in (j / 8 for j in range(1, 9)):
            pts.append(((1 - t) ** 2 * cur[0] + 2 * (1 - t) * t * c[0] + t * t * end[0],
                        (1 - t) ** 2 * cur[1] + 2 * (1 - t) * t * c[1] + t * t * end[1]))
            owner.append(i)
        cur = end
        k += 1 if not flags[nxt] & 1 else 2
        if flags[nxt] & 1:
            owner[-1] = nxt
    return np.array(pts[:-1]), owner[:-1]


def crossing(pts):
    """The first place a closed polyline crosses itself: (edge i, edge j, where), or None."""
    a, b = pts, np.roll(pts, -1, axis=0)
    n = len(a)
    d = b - a
    for i in range(n):
        p, r = a[i], d[i]
        q, s = a, d
        den = r[0] * s[:, 1] - r[1] * s[:, 0]
        qp = q - p
        with np.errstate(divide="ignore", invalid="ignore"):
            t = (qp[:, 0] * s[:, 1] - qp[:, 1] * s[:, 0]) / den
            u = (qp[:, 0] * r[1] - qp[:, 1] * r[0]) / den
        hit = (np.abs(den) > 1e-9) & (t > 1e-6) & (t < 1 - 1e-6) & (u > 1e-6) & (u < 1 - 1e-6)
        hit[max(0, i - 1):i + 2] = False
        if i == 0:
            hit[n - 1] = False
        if i == n - 1:
            hit[0] = False
        js = np.nonzero(hit)[0]
        if len(js):
            j = int(js[0])
            return i, j, tuple(p + t[j] * r)
    return None


def gap(coords, flags, idx, corner, reach=4):
    """How far an on-curve point sits from the rest of its own contour, leaving out its neighbours on either side:
    the thickness of the stroke it closes against, negative when the contour crosses itself; and the unit vector
    from the nearest point of that stroke to the corner."""
    pts, owner = flatten(coords, flags, idx)
    n, pos = len(idx), {p: k for k, p in enumerate(idx)}
    keep = np.array([min((pos[o] - pos[corner]) % n, (pos[corner] - pos[o]) % n) > reach for o in owner])
    a = pts
    b = np.roll(pts, -1, axis=0)
    p = np.array(coords[corner])
    d = b - a
    t = np.clip(np.einsum("ij,ij->i", p - a, d) / np.maximum(np.einsum("ij,ij->i", d, d), 1e-9), 0, 1)
    dist = np.linalg.norm(a + t[:, None] * d - p, axis=1)
    dist[~keep] = np.inf
    k = int(dist.argmin())
    away = p - (a[k] + t[k] * d[k])
    return float(dist[k]) * (-1 if crossing(pts) else 1), away / max(np.linalg.norm(away), 1e-9)


def uncross(out, flags, glyph):
    """Undo the places where a master's contour crosses itself. Thinning or thickening the strokes can carry a point
    past the edge facing it: Serif Italic u's bowl meets its stem on the counter's own edge at Black, and the x's arm
    overshoots its corner. A loop between neighbouring points is pulled shut where it crosses. Otherwise the corner
    nearest the crossing moves, with its handles, the way it faces the stroke across from it at Regular, until the
    neck there is as thick as in the Regular master, or as thick as it gets before the corner meets another stroke
    (at least MARGIN). Returns how many were fixed."""
    fixed = 0
    for idx in split(glyph):
        n, pos = len(idx), {p: k for k, p in enumerate(idx)}
        for key, coords in out.items():
            if key == "regular":
                continue
            for _ in range(4):
                pts, owner = flatten(coords, flags, idx)
                found = crossing(pts)
                if not found:
                    break
                i, j, where = found
                first, last = pos[owner[i]], pos[owner[j]]
                span = (last - first) % n
                if span <= 3:  # a handle overshoots its corner: close the loop at the crossing
                    start = first if not flags[owner[i]] & 1 else first + 1
                    for k in range(start, first + span + 1):
                        coords[idx[k % n]] = where
                    fixed += 1
                    continue
                corners = [p for p in idx if flags[p] & 1 and abs(coords[p][1]) >= 0.5]  # the baseline stays put
                if not corners:
                    break
                corner = min(corners, key=lambda p: math.dist(coords[p], where))
                if math.dist(coords[corner], where) > REACH:
                    break
                k = pos[corner]
                want, step = gap(out["regular"], flags, idx, corner)  # the way the corner faces its stroke at Regular
                want = max(MARGIN, want)
                group = [idx[(k + m) % n] for m in (0, 1) if m == 0 or not flags[idx[(k + m) % n]] & 1]
                back = 1
                while not flags[idx[(k - back) % n]] & 1:
                    back += 1
                saved = {p: coords[p] for p in idx}

                def moved_by(d):
                    """The contour with the corner moved d units along step, and the edge coming into it running
                    straight from the point before, with no hook at the end."""
                    trial = dict(saved)
                    for p in group:
                        trial[p] = (saved[p][0] + d * step[0], saved[p][1] + d * step[1])
                    (x0, y0), (x1, y1) = trial[idx[(k - back) % n]], trial[corner]
                    for m in range(1, back):
                        t = m / back
                        trial[idx[(k - back + m) % n]] = (x0 + t * (x1 - x0), y0 + t * (y1 - y0))
                    full = list(coords)
                    for p, xy in trial.items():
                        full[p] = xy
                    return full

                # the corner goes as far as it takes to make the neck as thick as at Regular, but no further than
                # REACH. Moving on, it can run into the stroke on its other side first (Serif Italic u's bowl meets
                # its stem in a notch that only takes about 12 units at Black): then it stops at the thickest neck
                # it can reach without crossing, if that keeps at least MARGIN.
                best = None
                for d in range(1, int(REACH) + 1):
                    trial = moved_by(d)
                    if crossing(flatten(trial, flags, idx)[0]):
                        continue
                    neck = gap(trial, flags, idx, corner)[0]
                    if neck >= MARGIN and (best is None or neck > best[0]):
                        best = (neck, trial)
                    if neck >= want:
                        break
                if best is None:  # this corner cannot undo it within REACH: leave it as it was
                    break
                for p in idx:
                    coords[p] = best[1][p]
                fixed += 1
    return fixed


TICK = 15.0       # units: a stretch of one piece this short, showing between stretches of another, is a tick
SLIVER = 3.0      # units: a stretch of one piece that never gets further than this outside another is a sliver


def inside(pts, xy):
    """Winding number of a closed polyline around a point."""
    a, b = pts, np.roll(pts, -1, axis=0)
    x, y = xy
    up = (a[:, 1] <= y) & (b[:, 1] > y)
    down = (a[:, 1] > y) & (b[:, 1] <= y)
    cross = (b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])
    return int(np.sum(up & (cross > 0)) - np.sum(down & (cross < 0)))


def nearest(pts, xy):
    """Distance from a point to a closed polyline, and the unit normal there pointing to the point."""
    a, b = pts, np.roll(pts, -1, axis=0)
    p = np.array(xy)
    d = b - a
    t = np.clip(np.einsum("ij,ij->i", p - a, d) / np.maximum(np.einsum("ij,ij->i", d, d), 1e-9), 0, 1)
    foot = a + t[:, None] * d
    dist = np.linalg.norm(foot - p, axis=1)
    k = int(dist.argmin())
    v = p - foot[k]
    return float(dist[k]), v / max(np.linalg.norm(v), 1e-9)


def spread(points, poly):
    """Distance from each of many points to a closed polyline."""
    a, b = poly, np.roll(poly, -1, axis=0)
    d = b - a
    t = np.clip(np.einsum("kij,ij->ki", points[:, None] - a[None], d) / np.maximum(np.einsum("ij,ij->i", d, d), 1e-9),
                0, 1)
    return np.linalg.norm(a[None] + t[..., None] * d[None] - points[:, None], axis=-1).min(1)


def ticks(polys):
    """Where overlapping pieces leave a tick or a sliver on the merged outline: a stretch of one piece, showing between
    stretches of another, that is shorter than TICK or never more than SLIVER outside the other. Returns
    (the piece that shows, the piece it should hide in, the points of that stretch)."""
    path = pathops.Path()
    pen = path.getPen()
    for poly in polys:
        pen.moveTo(tuple(poly[0]))
        for q in poly[1:]:
            pen.lineTo(tuple(q))
        pen.closePath()
    path.simplify(fix_winding=True)
    found = []
    for contour in path.contours:
        c = np.array([pt for seg, pts in contour.segments for pt in pts], float)
        if len(c) < 3:
            continue
        dist = np.stack([spread(c, poly) for poly in polys])
        own = np.where(dist.min(0) > 1.5, -1, dist.argmin(0))
        n = len(c)
        start = next((i for i in range(n) if own[i] != own[i - 1]), None)
        if start is None:
            continue
        runs, i = [], start
        while True:
            j, length = i, 0.0
            while own[(j + 1) % n] == own[i] and (j + 1) % n != start:
                length += float(np.linalg.norm(c[(j + 1) % n] - c[j % n]))
                j += 1
            runs.append((int(own[i]), length, [c[m % n] for m in range(i, j + 1)], [m % n for m in range(i, j + 1)]))
            i = (j + 1) % n
            if i == start:
                break
        for k, (o, length, stretch, at) in enumerate(runs):
            before, after = runs[k - 1][0], runs[(k + 1) % len(runs)][0]
            if o >= 0 and before >= 0 and before == after != o and (length < TICK or dist[before][at].max() < SLIVER):
                found.append((o, before, stretch))
    return found


PARALLEL = 4.0    # degrees: two straight edges this close in direction, and near each other, draw the same edge
NEAR = 12.0       # units
EDGE_MIN = 40.0   # units: shorter straight edges are corners and terminals, not stroke edges


def agree(out, flags, glyph):
    """Make an overlapping piece agree with the stroke it lies on. An arm drawn as its own piece over a stroke has
    an edge that should be the stroke's edge; where the masters move the two apart, the piece's edge shows a few
    units outside the stroke's and the outline steps and knobs where they meet (Serif Italic x's top right arm at
    Black). Where a master has carried an end of such an edge further outside the stroke than Regular has it, that
    end, with the corner it rounds, moves back to where Regular puts it (at least one unit inside the stroke's
    edge). Points on the baseline stay on it. Returns how many ends were moved."""
    moved = 0
    pieces = split(glyph)
    if len(pieces) < 2:
        return 0
    regular = out["regular"]
    for key, coords in out.items():
        if key == "regular":
            continue
        polys = [flatten(coords, flags, idx)[0] for idx in pieces]

        def edges(idx):
            n = len(idx)
            for k in range(n):
                a, b = idx[k], idx[(k + 1) % n]
                if flags[a] & 1 and flags[b] & 1 and math.dist(coords[a], coords[b]) > EDGE_MIN:
                    yield k, (k + 1) % n

        for bi, bidx in enumerate(pieces):
            for ai, aidx in enumerate(pieces):
                if ai == bi or not any(inside(polys[ai], coords[p]) for p in bidx):
                    continue
                for k0, k1 in edges(bidx):
                    p0, p1 = np.array(coords[bidx[k0]]), np.array(coords[bidx[k1]])
                    for j0, j1 in edges(aidx):
                        q0, q1 = np.array(coords[aidx[j0]]), np.array(coords[aidx[j1]])
                        u = (q1 - q0) / np.linalg.norm(q1 - q0)
                        v = (p1 - p0) / np.linalg.norm(p1 - p0)
                        if math.degrees(math.acos(min(1.0, abs(float(u @ v))))) > PARALLEL:
                            continue
                        normal = np.array([-u[1], u[0]])
                        off = [float((p - q0) @ normal) for p in (p0, p1)]
                        r0, r1 = np.array(regular[aidx[j0]]), np.array(regular[aidx[j1]])
                        ru = (r1 - r0) / max(np.linalg.norm(r1 - r0), 1e-9)
                        rn = np.array([-ru[1], ru[0]])
                        was = [float((np.array(regular[bidx[k]]) - r0) @ rn) for k in (k0, k1)]
                        along = sorted(float((p - q0) @ u) for p in (p0, p1))
                        if max(abs(o) for o in off) > NEAR or along[1] < 0 or along[0] > float((q1 - q0) @ u):
                            continue
                        # which side of the stroke's edge is ink
                        mid = (q0 + q1) / 2
                        ink = 1.0 if inside(polys[ai], tuple(mid + 2 * normal)) else -1.0
                        n = len(bidx)
                        for k, o, w, step in ((k0, off[0], was[0], -1), (k1, off[1], was[1], 1)):
                            if o * ink > -0.5 or (o - w) * ink > -1.0:
                                continue  # on or inside the stroke's edge, or no further out than at Regular
                            target = ink * max(1.0, w * ink) if w * ink > -0.5 else w
                            shift = (target - o) * normal
                            group, m = [k], k
                            while True:  # the corner this end rounds: points close by, away from the edge
                                m = (m + step) % n
                                if math.dist(coords[bidx[m]], coords[bidx[k]]) > NEAR or m in (k0, k1):
                                    break
                                group.append(m)
                            back = (k - step) % n
                            if not flags[bidx[back]] & 1:
                                group.append(back)
                            for g in group:
                                x, y = coords[bidx[g]]
                                if abs(y) > 0.5:
                                    coords[bidx[g]] = (x + shift[0], y + shift[1])
                            moved += 1
                        polys[bi] = flatten(coords, flags, bidx)[0]
    return moved


def tuck(out, flags, glyph):
    """Hide the ends of overlapping pieces. Where one contour lies over another (an arm or a serif drawn over a
    stroke), a corner or an edge of it that ends up just outside the other as the strokes change weight shows as a
    tick or a hairline sliver: Serif Italic x's top right arm ran a unit outside the stroke it crosses at Black, and
    k's arm bulged past its stem. Each point of the showing piece near the tick or sliver, and outside the piece it
    should hide in, moves MARGIN inside it with its handles. Returns how many were moved."""
    moved = 0
    pieces = split(glyph)
    if len(pieces) < 2:
        return 0
    for coords in out.values():
        for _ in range(3):
            polys = [flatten(coords, flags, idx)[0] for idx in pieces]
            found = ticks(polys)
            if not found:
                break
            for o, host, stretch in found:
                idx, poly = pieces[o], polys[host]
                n = len(idx)
                near = [k for k in range(n) if not inside(poly, coords[idx[k]])
                        and min(math.dist(coords[idx[k]], q) for q in stretch) < TICK]
                corners = [k for k in near if flags[idx[k]] & 1] or near
                for k in corners:
                    dist, normal = nearest(poly, coords[idx[k]])
                    if dist > TICK or abs(coords[idx[k]][1]) < 0.5:
                        continue  # too far to be a tick, or on the baseline, which nothing leaves
                    shift = -(dist + MARGIN) * normal
                    along = slide_in(coords, flags, idx, k, poly)
                    if along is not None:  # along its own flat edge, so the edge stays flat (k's arm serif at Black)
                        shift = along
                    for m in (-1, 0, 1):
                        q = idx[(k + m) % n]
                        if (m == 0 or not flags[q] & 1) and abs(coords[q][1]) >= 0.5:
                            coords[q] = (coords[q][0] + shift[0], coords[q][1] + shift[1])
                    moved += 1
    return moved


def slide_in(coords, flags, idx, k, poly):
    """How far to move point k along the straight edge it ends, level or upright, so it lies MARGIN inside poly:
    a serif's inner corner on the cut it shares with a stroke, moved across the cut, keeps the cut flat where a move
    along the nearest normal would notch it. None where no such edge leads inside within 2 TICK."""
    n = len(idx)
    p = np.array(coords[idx[k]], float)
    for m in (-1, 1):
        q = idx[(k + m) % n]
        if not flags[q] & 1:
            continue
        d = np.array(coords[q], float) - p
        if min(abs(d[0]), abs(d[1])) > 0.5 or np.linalg.norm(d) < 1:
            continue
        u = d / np.linalg.norm(d)
        for step in np.arange(0.5, min(2 * TICK, np.linalg.norm(d) / 2), 0.5):
            if inside(poly, p + u * step) and nearest(poly, p + u * step)[0] >= MARGIN:
                return u * step
    return None


STUB = 2.0        # units: the shortest a handle turned back the right way is left


def unflip(out, flags, glyph):
    """Turn handles back the way Regular points them. A handle that leaves its on-curve point one way at Regular and
    the opposite way in Thin or Black shrinks through nothing at some weight between, and the curve loops there:
    the base's superior 3 (and ³ ¾ ₃ and the numerator and denominator 3s) crossed itself at weight 765, where the
    handle out of the corner under its diagonal turns from pointing right at Regular to two units left at Black. In
    that master the handle takes Regular's direction, keeping its own length (at least STUB). Returns how many."""
    fixed = 0
    reg = out["regular"]
    for idx in split(glyph):
        n = len(idx)
        for k, p in enumerate(idx):
            if not flags[p] & 1:
                continue
            for m in (-1, 1):
                h = idx[(k + m) % n]
                if flags[h] & 1:
                    continue
                r = (reg[h][0] - reg[p][0], reg[h][1] - reg[p][1])
                lr = math.hypot(*r)
                if lr < 1:
                    continue
                for key, coords in out.items():
                    if key == "regular":
                        continue
                    v = (coords[h][0] - coords[p][0], coords[h][1] - coords[p][1])
                    if r[0] * v[0] + r[1] * v[1] > 0:
                        continue
                    length = max(math.hypot(*v), STUB)
                    coords[h] = (coords[p][0] + r[0] / lr * length, coords[p][1] + r[1] / lr * length)
                    fixed += 1
    return fixed


TURNED = 60.0     # degrees: a corner's handle turned further than this from Regular's is turned back


def unturn(out, flags, glyph):
    """Turn a corner's handles back toward Regular's direction where a master turns them more than TURNED but not
    yet the opposite way (unflip takes those). Serif a's terminal at Black left its cut corner heading up and left,
    80 degrees off Regular's up and right, and the outline crossed itself in a beak at the corner around weight 928.
    Only handles at corners: a smooth point's handles are kept in line by tangents. Returns how many moved."""
    fixed = 0
    reg = out["regular"]
    for idx in split(glyph):
        n = len(idx)
        for k, p in enumerate(idx):
            if not flags[p] & 1:
                continue
            a, b = idx[k - 1], idx[(k + 1) % n]
            if smooth(reg[p], reg[a], reg[b]):
                continue
            for h in (a, b):
                if flags[h] & 1:
                    continue
                r = np.subtract(reg[h], reg[p])
                if np.linalg.norm(r) < 1:
                    continue
                for key, coords in out.items():
                    if key == "regular":
                        continue
                    v = np.subtract(coords[h], coords[p])
                    if np.dot(r, v) <= 0 or angle(r, v) <= TURNED:
                        continue
                    length = max(float(np.linalg.norm(v)), STUB)
                    coords[h] = tuple(np.add(coords[p], r / np.linalg.norm(r) * length))
                    fixed += 1
    return fixed


INSET = 0.08      # a handle sits at least this share of its curve's chord inside the curve's two ends
INSET_MAX = 0.35  # and is pulled in no further than this, looking for a margin that holds between the masters
FLATTEN = 4.0     # units: a curve whose handle stands no further than this off its chord may become a straight cut


def unhook(out, flags, glyph):
    """Pull back handles that make a curve hook. A curve between two on-curve points runs past its end and turns
    back, or starts out backwards, when its handle lies beyond either end along the chord between them. Serif
    Italic k's head serif did so at Regular itself (the handle into the bracket stood 5 units past where the
    bracket meets the arm), and K, X, b and k hooked at weights between the masters. In each master the handle
    keeps its distance from the chord and slides along it to at least INSET of the chord inside both ends; where
    some weight between two masters still hooks, the side master's handle is pulled in further, up to INSET_MAX.
    Returns how many handles moved."""
    keys = ("thin", "regular", "black")
    fixed = 0

    def along(coords, a, c, b):
        """The handle's place along the chord, as a share of it (0 at the start, 1 at the end), and the chord."""
        s, p, h = np.array(coords[a]), np.array(coords[b]), np.array(coords[c])
        chord = p - s
        length = float(np.linalg.norm(chord))
        return (float((h - s) @ chord) / length ** 2 if length else 0.5), chord, length

    def slide(coords, a, c, b, share):
        u, chord, length = along(coords, a, c, b)
        if length < 8:
            return False
        want = min(max(u, share), 1 - share)
        if want == u:
            return False
        x, y = coords[c]
        coords[c] = (x + (want - u) * chord[0], y + (want - u) * chord[1])
        return True

    def hooks_between(a, c, b, side):
        """Whether some weight between Regular and the side master hooks this curve: the handle's offset from
        either end, against the chord, is a quadratic in the weight, so its least value is at an end or its vertex.
        The chord may shrink to nothing on the way (Ⅿ's points slide round its corners), which is no excuse."""
        reg, far = (np.array([out[m][q] for q in (a, c, b)], float) for m in ("regular", side))
        for i, j in ((0, 1), (1, 2)):
            u0, du = reg[j] - reg[i], (far[j] - far[i]) - (reg[j] - reg[i])
            v0, dv = reg[2] - reg[0], (far[2] - far[0]) - (reg[2] - reg[0])
            qa, qb, qc = float(du @ dv), float(u0 @ dv + du @ v0), float(u0 @ v0)
            ts = [0.0, 1.0] + ([-qb / (2 * qa)] if qa > 1e-12 else [])
            if min(qa * t * t + qb * t + qc for t in ts if 0 <= t <= 1) < -1e-6:
                return True
        return False

    for idx in split(glyph):
        n = len(idx)
        for k, c in enumerate(idx):
            a, b = idx[k - 1], idx[(k + 1) % n]
            if flags[c] & 1 or not flags[a] & 1 or not flags[b] & 1:
                continue  # only a handle between two on-curve points, so no other curve changes
            before, after = idx[k - 2], idx[(k + 2) % n]
            for key in keys:
                u, _, length = along(out[key], a, c, b)
                if length < 8 or 0 <= u <= 1:
                    continue
                # an end that runs on smoothly into the next stroke (Serif Italic w's and y's tops at Black) keeps its
                # tangent: the end slides on along it, away from the handle, instead of the handle turning
                end, beyond = (b, after) if u > 1 else (a, before)
                if smooth_through(out["regular"], c, end, beyond) and extend(out[key], a, c, b, end, beyond):
                    fixed += 1
                elif slide(out[key], a, c, b, INSET):
                    fixed += 1
            for side in ("thin", "black"):
                share = INSET
                while hooks_between(a, c, b, side) and share < INSET_MAX:
                    share += 0.05
                    if slide(out[side], a, c, b, share):
                        fixed += 1
            share = INSET
            while any(hooks_between(a, c, b, side) for side in ("thin", "black")) and share < INSET_MAX:
                # where the chord turns far between the masters (Serif Italic K's and k's arms), the side masters
                # alone cannot keep it: every master's handle is pulled in together
                share += 0.05
                fixed += sum(slide(out[key], a, c, b, share) for key in keys)
            if any(hooks_between(a, c, b, side) for side in ("thin", "black")) and all(
                    off(out[key], a, c, b) <= FLATTEN for key in keys):
                # a curve whose two ends pass each other between the masters (the base's Ⅿ slides its points round
                # its corners from weight to weight) hooks for any handle off the line; a corner round that small
                # is drawn as a straight cut instead
                for key in keys:
                    (x0, y0), (x1, y1) = out[key][a], out[key][b]
                    out[key][c] = ((x0 + x1) / 2, (y0 + y1) / 2)
                fixed += 1
    return fixed


def smooth_through(coords, c, end, beyond):
    """Whether the outline runs on through `end` without turning, from handle c to the point beyond it."""
    u = np.subtract(coords[end], coords[c])
    v = np.subtract(coords[beyond], coords[end])
    return np.linalg.norm(u) >= 1 and np.linalg.norm(v) >= 1 and angle(u, v) <= SMOOTH


def extend(coords, a, c, b, end, beyond):
    """Move a curve's end on along its tangent, away from the handle, until the handle sits INSET inside the curve,
    without passing more than 0.8 of the way to the point beyond. Returns whether it moved."""
    p, h, q = (np.array(coords[i], float) for i in (end, c, beyond))
    way = p - h
    if np.linalg.norm(way) < 1e-6:
        return False
    way /= np.linalg.norm(way)
    room = 0.8 * float((q - p) @ way)
    if room <= 0:
        return False

    def ok(d):
        trial = dict(enumerate(coords))
        trial[end] = tuple(p + way * d)
        s, e, hh = (np.array(trial[i], float) for i in (a, b, c))
        chord = e - s
        u = float((hh - s) @ chord) / float(chord @ chord)
        return INSET <= u <= 1 - INSET

    if not ok(room):
        return False
    lo, hi = 0.0, room
    for _ in range(30):
        mid = (lo + hi) / 2
        lo, hi = (lo, mid) if ok(mid) else (mid, hi)
    coords[end] = tuple(p + way * hi)
    return True


def off(coords, a, c, b):
    """How far a handle stands off the straight line between its curve's two ends, in units."""
    s, p, h = np.array(coords[a]), np.array(coords[b]), np.array(coords[c])
    chord = p - s
    length = float(np.linalg.norm(chord))
    if not length:
        return float(np.linalg.norm(h - s))
    return abs(float(chord[0] * (h - s)[1] - chord[1] * (h - s)[0])) / length


CLEAR = 1.5       # units: a seated corner stays at least this far inside the stroke it rests on, at every weight
SAMPLES = 16      # weights tried between each pair of neighbouring masters


ON_EDGE = 1.0     # units: a point this close to another piece's straight edge rests on it


def sink(out, flags, glyph):
    """Sink a curve's end that rests on another piece's straight edge (a bracket's root on its stem) into that piece,
    in Thin and Black, as far as keeps it inside at every weight between them and Regular. Each master sets the root
    on the edge, but at its own share of the way along it, so the weights between carried it off the line, outside
    the stem, a step where bracket and stem met (Serif Italic k's foot, 2 to 3 units). Inside, the bracket only
    crosses into the stem. The root's handle, on the same line, moves with it. Returns how many points moved."""
    pieces = split(glyph)
    edges = [(pi, i, idx[(k + 1) % len(idx)]) for pi, idx in enumerate(pieces) for k, i in enumerate(idx)
             if flags[i] & 1 and flags[idx[(k + 1) % len(idx)]] & 1]

    def place(coords, q, e0, e1):
        a, b, x = (np.array(coords[i], float) for i in (e0, e1, q))
        d = b - a
        length = float(np.linalg.norm(d))
        if length < 8:
            return None
        return float((x - a) @ d) / length ** 2, float(d[0] * (x - a)[1] - d[1] * (x - a)[0]) / length

    moved = 0
    for side in ("thin", "black"):
        for pi, idx in enumerate(pieces):
            n = len(idx)
            for k, q in enumerate(idx):
                if not flags[q] & 1:
                    continue
                for pj, e0, e1 in edges:
                    if pj == pi:
                        continue
                    spots = [place(out[m], q, e0, e1) for m in ("regular", side)]
                    if any(sp is None or abs(sp[1]) > ON_EDGE or not 0.02 <= sp[0] <= 0.98 for sp in spots):
                        continue
                    handles = [h for h in (idx[k - 1], idx[(k + 1) % n]) if not flags[h] & 1 and all(
                        (sp := place(out[m], h, e0, e1)) is not None and abs(sp[1]) <= ON_EDGE
                        for m in ("regular", side))]
                    if not handles:
                        continue
                    reg = np.array([out["regular"][i] for i in pieces[pj]], float)
                    a, b = np.array(out["regular"][e0], float), np.array(out["regular"][e1], float)
                    normal = np.array([-(b - a)[1], (b - a)[0]]) / np.linalg.norm(b - a)
                    if not inside(reg, tuple(np.array(out["regular"][q]) + normal * 3)):
                        normal = -normal
                    if not inside(reg, tuple(np.array(out["regular"][q]) + normal * 3)):
                        continue
                    sign = 1.0 if normal @ np.array([-(b - a)[1], (b - a)[0]]) > 0 else -1.0
                    need, worst = 0.0, 0.0
                    for t in np.linspace(1 / SAMPLES, 1, SAMPLES):
                        mix = {i: np.array(out["regular"][i]) + (np.array(out[side][i]) - np.array(out["regular"][i])) * t
                               for i in (q, e0, e1)}
                        d = mix[e1] - mix[e0]
                        depth = sign * float(d[0] * (mix[q] - mix[e0])[1] - d[1] * (mix[q] - mix[e0])[0]) / max(
                            float(np.linalg.norm(d)), 1e-9)
                        worst = max(worst, -depth)
                        need = max(need, -depth / t)
                    if worst <= 0.25 or need + 0.5 > REACH:
                        break  # it stays on the edge, or so near, at every weight: nothing to sink
                    need += 0.5
                    a, b = np.array(out[side][e0], float), np.array(out[side][e1], float)
                    inward = sign * np.array([-(b - a)[1], (b - a)[0]]) / np.linalg.norm(b - a)
                    for i in [q] + handles:
                        out[side][i] = tuple(np.array(out[side][i]) + inward * need)
                        moved += 1
                    break
    return moved


def seat(out, flags, glyph):
    """Keep the joins between overlapping pieces closed between the masters too. A serif or an ogonek drawn over a
    stroke has corners that sit on that stroke's edge at Regular, but in Thin and Black the two pieces were made
    thinner or thicker separately, and between masters a point moves in a straight line while an edge turns. So a
    corner can come out at other weights and show as a shelf or a tick (Serif Italic A's foot serif from weight 456
    to 863, k's serif from 431 to 944), or a stem can grow wider than the ogonek under it (Serif Italic Į at Black).
    Only the smaller of two pieces moves; the letter it is drawn over keeps its shape.

      * a corner of the smaller piece that Regular puts inside the larger one, or within a unit of its edge, and some
        weight puts outside it, moves with its handles into the larger piece until it is CLEAR inside at every
        weight. Regular moves only as far as it must (at most CLEAR plus a unit); Thin and Black move the rest, as
        little as covers every weight between them and Regular, and no more than REACH.
      * on the baseline, where the smaller piece's corner meets a corner of the larger one at Regular, it follows
        that corner along the baseline in Thin and Black, so the two stay as they meet at Regular at every weight.

    Returns how many corners were moved."""
    pieces = split(glyph)
    if len(pieces) < 2:
        return 0
    keys = ("thin", "regular", "black")

    def area(poly):
        x, y = poly[:, 0], poly[:, 1]
        return abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2

    def depth(poly, xy):
        dist, _ = nearest(poly, xy)
        return dist if inside(poly, xy) else -dist

    def polys(coords):
        return [flatten(coords, flags, idx)[0] for idx in pieces]

    def along(side, s):
        """Coordinates s of the way from Regular to the side master."""
        return [(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s) for (x0, y0), (x1, y1) in zip(out["regular"], out[side])]

    steps = [s / SAMPLES for s in range(1, SAMPLES + 1)]
    sizes = [area(poly) for poly in polys(out["regular"])]
    def settle(bi, k):
        """Seat corner k of piece bi; True if it moved."""
        bidx = pieces[bi]
        n, p = len(bidx), bidx[k]
        handles = [bidx[(k + m) % n] for m in (-1, 1) if not flags[bidx[(k + m) % n]] & 1]
        larger = [ai for ai in range(len(pieces)) if ai != bi and sizes[ai] > sizes[bi]]  # only the smaller moves
        if not larger:
            return False

        def cover(coords):
            """How deep the point lies in whichever larger piece covers it most (negative: outside them all)."""
            ps = polys(coords)
            return max(depth(ps[ai], coords[p]) for ai in larger)

        d_reg = cover(out["regular"])
        if not -1.0 <= d_reg <= NEAR:
            return False  # well inside, or drawn to stand outside: not a corner resting on a stroke's edge
        frames = {side: [(s, along(side, s)) for s in steps] for side in ("thin", "black")}
        if min(cover(c) for f in frames.values() for _, c in f) >= CLEAR:
            return False
        regs = polys(out["regular"])
        ai = max(larger, key=lambda ai: depth(regs[ai], out["regular"][p]))  # the piece it rests on
        if abs(out["regular"][p][1]) < 0.5:
            # on the baseline: follow the larger piece's corner that it meets at Regular
            mates = [q for q in pieces[ai] if flags[q] & 1 and abs(out["regular"][q][1]) < 0.5
                     and math.dist(out["regular"][q], out["regular"][p]) <= NEAR]
            if not mates:
                return False
            q = min(mates, key=lambda q: math.dist(out["regular"][q], out["regular"][p]))
            for side in ("thin", "black"):
                dx = (out[side][q][0] - out["regular"][q][0]) - (out[side][p][0] - out["regular"][p][0])
                for r in [p] + handles:
                    x, y = out[side][r]
                    out[side][r] = (x + dx, y)
            return True
        # the way into the piece it rests on at Regular: its nearest edge's normal, turned to the side with ink
        dist, normal = nearest(regs[ai], out["regular"][p])
        foot = np.array(out["regular"][p]) - dist * normal
        into = normal if inside(regs[ai], tuple(foot + 2 * normal)) else -normal
        lift = max(0.0, CLEAR - d_reg)
        need = {side: max(0.0, max((CLEAR - lift - cover(c)) / s for s, c in f)) for side, f in frames.items()}
        if max(need.values()) > REACH:
            return False
        for key in keys:
            shift = (lift + need.get(key, 0.0)) * into
            for r in [p] + handles:
                x, y = out[key][r]
                out[key][r] = (x + shift[0], y + shift[1])
        return True

    moved = 0
    for bi, bidx in enumerate(pieces):
        for k, p in enumerate(bidx):
            if flags[p] & 1 and settle(bi, k):
                moved += 1
    return moved


def tangents(out, flags, glyph, only=None):
    """Where a curve runs smoothly through a point in Regular but bends there in another master (by no more than
    HITCH), line that master's handles up, so no weight shows a hitch the Regular drawing does not have."""
    fixed = 0
    for idx in split(glyph):
        n = len(idx)
        for k, i in enumerate(idx):
            if only is not None and i not in only:
                continue
            a, b = idx[k - 1], idx[(k + 1) % n]
            if not flags[i] & 1 or (flags[a] & 1 and flags[b] & 1):
                continue
            reg = out["regular"]
            if not smooth(reg[i], reg[a], reg[b]):
                continue
            for m, c in out.items():
                if m == "regular" or smooth(c[i], c[a], c[b]):
                    continue
                u, v = (c[i][0] - c[a][0], c[i][1] - c[a][1]), (c[b][0] - c[i][0], c[b][1] - c[i][1])
                short = min(math.hypot(*u), math.hypot(*v))
                if short < 1:
                    continue
                # a master's real corner is a turn of more than HITCH beyond what whole units explain, between
                # handles long enough to show it; a stub of a handle turned aside (Sans Italic r.ss03's at Thin)
                # is no corner, and a weight between bends it the wrong way
                if angle(u, v) - math.degrees(math.atan(1.0 / short)) > HITCH and short >= STUB_SHOWS:
                    continue
                meet = corner_meet(c, flags, idx, k)
                if meet:
                    for q, xy in meet:
                        c[q] = xy
                else:
                    c[a], c[b] = align(c[i], c[a], c[b], flags[a], flags[b])
                fixed += 1
    return fixed


def corner_meet(c, flags, idx, k):
    """Where a curve runs into a straight edge, its handle moved to where the curve's starting tangent meets the
    edge's line: the point then runs through smoothly and the curve's other end keeps its tangent. Turning the
    handle instead (Sans Italic ľ's apostrophe at Thin, a 4-unit handle 28° off its edge) bent the other end.
    Where they meet at the point itself, the round has collapsed in this master into a straight run with a corner
    at its end (Sans Italic ľ at Thin); it is drawn again: the handle goes to the corner and the point moves down
    the edge by ROUND_BACK of the run. Returns [(index, new place)], or None where the lines meet behind either end
    or the curve's other end is a handle too."""
    n = len(idx)
    a, i, b = idx[k - 1], idx[k], idx[(k + 1) % n]
    if flags[a] & 1 and not flags[b] & 1:
        handle, start, edge = b, idx[(k + 2) % n], a
    elif flags[b] & 1 and not flags[a] & 1:
        handle, start, edge = a, idx[k - 2], b
    else:
        return None
    if not flags[start] & 1:
        return None
    p, s, h, e = (np.array(c[q], float) for q in (i, start, handle, edge))
    d1, d2 = h - s, p - e  # along the curve's start tangent, and along the edge running into the point
    cross = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(cross) < 1e-9:
        return None
    w = e - s
    t1 = (w[0] * d2[1] - w[1] * d2[0]) / cross   # s + t1 d1 = e + t2 d2
    t2 = (w[0] * d1[1] - w[1] * d1[0]) / cross
    if t1 <= 0.1:
        return None  # the lines meet behind the curve's start
    if abs(t2 - 1) * np.linalg.norm(d2) < 1:  # at the point: a collapsed round
        back = p - d2 / np.linalg.norm(d2) * ROUND_BACK * np.linalg.norm(p - s)
        return [(handle, (float(p[0]), float(p[1]))), (i, (float(back[0]), float(back[1])))]
    if t2 <= 1.0:
        return None  # on the edge short of the point
    meet = s + d1 * t1
    if np.linalg.norm(meet - h) > 3 * max(np.linalg.norm(h - p), 1.0):
        return None  # too far from where the handle was: that is a different curve
    return [(handle, (float(meet[0]), float(meet[1])))]


def drawn(coords, flags, rings):
    """The contours as soundness.py and mask.py read them, rounded to whole units as they are saved."""
    return [(np.round(np.array([coords[i] for i in ring], float)), np.array([flags[i] & 1 for i in ring], bool))
            for ring in rings]


def slips(shape, slant):
    """What mask.py finds wrong with one weight of a glyph on its own: kinks, waves, spikes, edges a little off level."""
    return mask.check(("", "", "", None, shape, None, slant))


def faults(out, flags, glyph, slant):
    """(how many failures soundness.py finds in the glyph drawn from these masters, how many mask.py finds in the masters).
    Both read whole units: a handle that sits exactly at its curve's end can hook once rounded (Serif Italic X at Thin)."""
    shapes = [drawn(out[key], flags, split(glyph)) for key in ("thin", "regular", "black")]
    return len(soundness.faults(shapes, [(0, 1), (1, 2)])), sum(len(slips(shape, slant)) for shape in shapes)


def settle(coords, flags, rings, slant, score):
    """Move single points of one master by a unit where that is all it takes to lose a bend that rounding to whole units
    leaves. `score` gives what is wrong with the glyph as it stands: a move stays only if it lowers that."""
    left = score()
    for _, x, y, _ in slips(drawn(coords, flags, rings), slant):
        near = sorted((math.dist(coords[i], (x, y)), i) for ring in rings for i in ring)
        for (away, i), (dx, dy) in product(near, ((1, 0), (-1, 0), (0, 1), (0, -1))):
            if away > SETTLE:
                break
            was = coords[i]
            coords[i] = (round(was[0]) + dx, round(was[1]) + dy)
            now = score()
            if now < left:
                left = now
                break
            coords[i] = was


def harmonise(masters, flags, glyph, slant):
    """New coordinates for each master (a dict of lists), and how many points were changed."""
    out = {k: list(c) for k, c in masters.items()}
    changed, score = 0, None
    # tidying can leave a fault a repair before it would have fixed (Serif ķ jogged after the handles were lined
    # up, where seat clears it): faults left after a round get another
    for _ in range(ROUNDS):
        before = changed
        for repair in (unflip, unturn, unhook, uncross, agree, tuck, sink, seat):
            trial = {k: list(c) for k, c in out.items()}
            moved = repair(trial, flags, glyph)
            if not moved:
                continue
            if score is None:
                score = faults(out, flags, glyph, slant)
            better = faults(trial, flags, glyph, slant)
            if better < score:  # a repair stays only if less is wrong with the glyph afterwards
                out, score, changed = trial, better, changed + moved
        # the passes below line up handles and spacing; they stay only if no more is wrong
        # (lining up b's and ¶'s handles alone made curves there hook at Thin and Black)
        # point by point: one point lined up for the better must not wait on another that makes things worse (Serif
        # Italic k's bracket kinked between Thin and Regular while a serif elsewhere in the glyph held the pass back)
        for tidy in (tangents, even):
            trial = {k: list(c) for k, c in out.items()}
            if not tidy(trial, flags, glyph):
                continue
            if score is None:
                score = faults(out, flags, glyph, slant)
            better = faults(trial, flags, glyph, slant)
            if better <= score:
                out, score, changed = trial, better, changed + 1
                continue
            for i in range(len(flags)):
                trial = {k: list(c) for k, c in out.items()}
                if not tidy(trial, flags, glyph, only={i}):
                    continue
                better = faults(trial, flags, glyph, slant)
                if better <= score:
                    out, score, changed = trial, better, changed + 1
        if changed == before or not score[0]:
            break
    if changed and score[1]:
        for coords in out.values():
            settle(coords, flags, split(glyph), slant, lambda: faults(out, flags, glyph, slant))
    return out, changed


def even(out, flags, glyph, only=None):
    """Give each smooth point the same place between its two handles in every master, so the curve through it
    keeps its proportions across weights. Returns how many points moved."""
    changed = 0
    for idx in split(glyph):
        n = len(idx)
        for k, i in enumerate(idx):
            if only is not None and i not in only:
                continue
            a, b = idx[k - 1], idx[(k + 1) % n]
            if not flags[i] & 1 or (flags[a] & 1 and flags[b] & 1):
                continue
            pts = {m: (c[a], c[i], c[b]) for m, c in out.items()}
            if not all(smooth(p, pa, pb) for pa, p, pb in pts.values()):
                continue
            ways = [(pb[0] - pa[0], pb[1] - pa[1]) for pa, _, pb in pts.values()]
            if max(angle(ways[0], w) for w in ways[1:]) <= SAME_WAY:
                continue
            ratio = {m: math.dist(pa, p) / math.dist(p, pb) for m, (pa, p, pb) in pts.items()}
            want = math.exp(sum(math.log(r) for r in ratio.values()) / len(ratio))
            t = want / (1 + want)
            moved = {m: (pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t) for m, (pa, _, pb) in pts.items()}
            # the point stays between its neighbours, on the line through them, so no other point's tangent changes;
            # next to a straight edge it may only move a little, or the curve beside it would change shape
            short = {m: min(math.dist(pa, p), math.dist(p, pb)) for m, (pa, p, pb) in pts.items()}
            if (flags[a] & 1 or flags[b] & 1) and any(math.dist(moved[m], pts[m][1]) > LEAST_SHARE * short[m]
                                                      for m in pts):
                continue
            for m, xy in moved.items():
                out[m][i] = xy
            changed += 1
    return changed


def straighten(glyph):
    """In a static font, line up the handles on either side of every point where a curve runs through with a slight
    turn (more than whole-unit rounding explains, no more than KINK): a hitch in what was drawn as one smooth curve.
    Each handle keeps its length; beside a straight edge the handle takes the edge's direction. Returns how many."""
    coords, flags = [tuple(map(float, p)) for p in glyph.coordinates], glyph.flags
    changed = 0
    for idx in split(glyph):
        n = len(idx)
        for k, i in enumerate(idx):
            a, b = idx[k - 1], idx[(k + 1) % n]
            if not flags[i] & 1 or (flags[a] & 1 and flags[b] & 1):
                continue
            p, pa, pb = coords[i], coords[a], coords[b]
            u, v = (p[0] - pa[0], p[1] - pa[1]), (pb[0] - p[0], pb[1] - p[1])
            lu, lv = math.hypot(*u), math.hypot(*v)
            if lu < 1 or lv < 1:
                continue
            turn = angle(u, v)
            if turn <= SMOOTH + math.degrees(math.atan(0.71 / lu) + math.atan(0.71 / lv)) or turn > KINK:
                continue
            coords[a], coords[b] = align(p, pa, pb, flags[a], flags[b])
            changed += 1
    glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in coords])
    return changed


def work(job):
    gname, masters, flags, glyph, slant = job
    return gname, *harmonise(masters, flags, glyph, slant)


def run(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already harmonised: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font.get("gvar")
    slant = math.tan(math.radians(-font["post"].italicAngle))
    if gvar is None:  # Mono: one weight, so nothing to keep in step
        fixed = {g: straighten(glyf[g]) for g in font.getGlyphOrder()
                 if not glyf[g].isComposite() and glyf[g].numberOfContours > 0}
        for g in (g for g, n in fixed.items() if n):
            glyf[g].recalcBounds(glyf)
        mark(font)
        save(font, path)
        print(f"{path.relative_to(ROOT)}: {sum(fixed.values())} points straightened in"
              f" {sum(1 for n in fixed.values() if n)} glyphs")
        return
    instances = {k: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
                 for k, w in WEIGHTS.items()}
    jobs, total, glyphs = [], 0, 0
    for gname in font.getGlyphOrder():
        glyph = glyf[gname]
        if glyph.isComposite() or glyph.numberOfContours <= 0 or gname not in gvar.variations:
            continue
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        if set(old) != set(AXES.values()) or len(gvar.variations[gname]) != 2:
            continue  # only the plain thin/black masters this build makes
        masters = {k: [(float(x), float(y)) for x, y in g[gname].coordinates] for k, g in instances.items()}
        jobs.append((gname, masters, list(glyph.flags), glyph, slant))
    with Pool() as pool:
        done = pool.map(work, jobs, chunksize=4)
    for gname, new, changed in done:
        if not changed:
            continue
        glyph = glyf[gname]
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in new["regular"]])
        glyph.recalcBounds(glyf)
        gvar.variations[gname] = [
            TupleVariation({"wght": axis}, [(round(x) - round(x0), round(y) - round(y0))
                                            for (x, y), (x0, y0) in zip(new[key], new["regular"])]
                           + list(old[axis].coordinates[-4:]))
            for key, axis in AXES.items()]
        total += changed
        glyphs += 1
    mark(font)
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {total} points harmonised in {glyphs} glyphs")


def mark(font):
    """Note in the font's description that this step has run, so it does not run on its own work."""
    for rec in [r for r in font["name"].names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"


def main():
    for path in font_paths():
        run(path)


if __name__ == "__main__":
    main()
