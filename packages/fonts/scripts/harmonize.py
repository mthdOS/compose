#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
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
smooth whatever the proportions. Mono has one weight and no masters; there the pass lines up the two handles at
any point where a curve turns slightly, a hitch the base left in a few letters (b d m æ ;).

Run after accents.py and before bearings.py (bun run build does all of them). Rewrites all three families in place.
"""
import math
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
WEIGHTS = {"thin": 100, "regular": 400, "black": 950}
AXES = {"thin": (-1.0, -1.0, 0.0), "black": (0.0, 1.0, 1.0)}
SMOOTH = 3.0      # degrees: a point that turns more than this (beyond what whole-unit coordinates explain) is a corner
KINK = 15.0       # degrees: in Mono, a turn up to this between two handles is a hitch in a curve, not a corner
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


def harmonise(masters, flags, glyph):
    """New coordinates for each master (a dict of lists), and how many points were changed."""
    out = {k: list(c) for k, c in masters.items()}
    changed = 0
    for idx in split(glyph):
        n = len(idx)
        for k, i in enumerate(idx):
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
    return out, changed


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
            if flags[a] & 1:      # a straight edge comes in: the handle out follows it
                d = (u[0] / lu, u[1] / lu)
            elif flags[b] & 1:    # a straight edge goes out: the handle in follows it
                d = (v[0] / lv, v[1] / lv)
            else:
                d = (u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv)
                d = (d[0] / math.hypot(*d), d[1] / math.hypot(*d))
            if not flags[a] & 1:
                coords[a] = (p[0] - d[0] * lu, p[1] - d[1] * lu)
            if not flags[b] & 1:
                coords[b] = (p[0] + d[0] * lv, p[1] + d[1] * lv)
            changed += 1
    glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in coords])
    return changed


def run(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already harmonised: rebuild it first (bun run build)")
    glyf, gvar = font["glyf"], font.get("gvar")
    if gvar is None:  # Mono: one weight, so nothing to keep in step, but the base left a few hitches in its curves
        fixed = {g: straighten(glyf[g]) for g in font.getGlyphOrder()
                 if not glyf[g].isComposite() and glyf[g].numberOfContours > 0}
        for g in (g for g, n in fixed.items() if n):
            glyf[g].recalcBounds(glyf)
        save(font, path)
        print(f"{path.relative_to(ROOT)}: {sum(fixed.values())} points straightened in"
              f" {sum(1 for n in fixed.values() if n)} glyphs")
        return
    instances = {k: instantiateVariableFont(TTFont(path), {"wght": w}, inplace=False)["glyf"]
                 for k, w in WEIGHTS.items()}
    total = glyphs = 0
    for gname in font.getGlyphOrder():
        glyph = glyf[gname]
        if glyph.isComposite() or glyph.numberOfContours <= 0 or gname not in gvar.variations:
            continue
        old = {tuple(v.axes["wght"]): v for v in gvar.variations[gname] if "wght" in v.axes}
        if set(old) != set(AXES.values()) or len(gvar.variations[gname]) != 2:
            continue  # only the plain thin/black masters this build makes
        masters = {k: [(float(x), float(y)) for x, y in g[gname].coordinates] for k, g in instances.items()}
        new, changed = harmonise(masters, list(glyph.flags), glyph)
        if not changed:
            continue
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in new["regular"]])
        glyph.recalcBounds(glyf)
        gvar.variations[gname] = [
            TupleVariation({"wght": axis}, [(round(x) - round(x0), round(y) - round(y0))
                                            for (x, y), (x0, y0) in zip(new[key], new["regular"])]
                           + list(old[axis].coordinates[-4:]))
            for key, axis in AXES.items()]
        total += changed
        glyphs += 1
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {total} points harmonised in {glyphs} glyphs")


def save(font, path):
    for rec in [r for r in font["name"].names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            run(path)
