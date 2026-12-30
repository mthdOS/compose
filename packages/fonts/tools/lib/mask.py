"""Lay a geometric mask over every glyph and list each point that misses it by a little.

The mask is what the letters of a family share: the baseline, x-height, cap, ascender and descender lines, the lines
their round forms overshoot to, the widths of their stems and bars, and the slant. A point far from a line of the mask
belongs somewhere else. A point almost on it was meant to be on it, and that is what this reports, at Thin, Regular and
Black:

  line     A flat edge, or the top or bottom of a curve, lies within NEAR units of a line of the mask but not on it.
  level    A straight edge is a unit or two off level, off upright, or in the italics off the slant.
  stem     A stem is almost as wide as the family's stems (capitals, small letters and figures each have theirs).
  bar      A level bar is almost as thick as the family's bars.
  kink     Two pieces of a curve meet at a slight angle, where the eye expects one curve.
  wave     A curve bends the other way for a moment: a lump or a flat spot.
  speck    A straight edge shorter than SPECK units, left over from an edit.
  spur     The outline runs out to a point and doubles straight back: a spike with no width.
  mirror   A letter whose halves mirror each other (H I O T o ...) has one half of its silhouette drawn differently.

Coordinates are whole units, so each check allows for the rounding of its own points. Points inside another piece of the
same glyph are skipped: they do not show. Accented letters are built from the plain ones and are not checked again.
The outlines check tests the outlines sound at every weight; this checks that they agree with each other.

    bun run mask                                  every family
    bun run mask --only Serif --glyphs xk1        some families, some glyphs
    bun run mask --svg /tmp/mask                  draw each reported glyph over the mask, faults in red

Exits 1 if anything is reported."""
import argparse
import math
import sys
import unicodedata
from collections import Counter, defaultdict
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.fonts import FILES as FONTS, MASTERS, ROOT
from tools.lib.soundness import contours, flatten, segments

NEAR = 6.0        # units: a level extreme this close to a line of the mask was meant to be on it
ON = 1.0          # units: this close is on it (each of the two is a rounded number)
ROUND_ON = 2.0    # units: the same for the overshoot of round forms, which differs a little with their width
FLAT = 12.0       # units: the shortest edge that counts as straight for `line` and `level`
OFF = 2.0         # units: an edge this far off level or upright, end to end, was meant to be level or upright
SLANT_ON = 1.25   # units: how far rounding alone can put the ends of a slanted edge off the slant
STEM_ON = 1.5     # units: a stem or bar within this of the family's is the same ...
STEM_SHARE = 0.025  # ... or within this share of it: what a reader cannot tell apart, even at Black
CROWDED = "mwMWæœÆŒĲ&"  # letters with three or more strokes side by side, whose stems are thinner on purpose
STEM_NEAR = 0.12  # share: one further off than this is meant to differ
KINK = 4.0        # degrees: a joint of a curve turning more than this shows ...
CORNER = 20.0     # ... and one turning more than this is a corner drawn on purpose
WAVE = 7.0        # degrees: a curve that turns back by more than this (a flag's top is hollow by 6) ...
SWELL = 14.0      # ... but less than this has a lump; more is a shape of its own
LENGTH = 16.0     # units: a bend shorter than this is a corner's rounding, not a lump
SPECK = 2.0       # units
SPUR = 179.0      # degrees
MIRROR = 2.0      # units: the halves of a symmetrical letter may differ by this much
SYMMETRIC = {"Sans": "HIOTo0|", "Serif": "HIOTo0|", "Mono": "HIOTo|"}
SMALL, CAPS, FIGURES = "abcdefghijklmnopqrstuvwxyz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789"


class Sheet:
    """One weight of one font: its outlines, and the mask they are held against."""

    def __init__(self, font, glyf, slant):
        self.cmap, self.glyf, self.slant = font.getBestCmap(), glyf, slant

    def rings(self, name):
        return contours(self.glyf, name)

    def span(self, char):
        ys = np.concatenate([pts[:, 1] for pts in (flatten(segments(p[None], on))[0]
                                                   for p, on in self.rings(self.cmap[ord(char)]))])
        return float(ys.min()), float(ys.max())


def kind_of(name, char):
    """Which mask a glyph is held against: small letters, capitals or figures. None for the rest."""
    if not char:
        return None
    if char in SMALL or (unicodedata.category(char) == "Ll" and len(unicodedata.normalize("NFD", char)) == 1):
        return "small"
    if char in CAPS or (unicodedata.category(char) == "Lu" and len(unicodedata.normalize("NFD", char)) == 1):
        return "caps"
    return "figures" if char in FIGURES else None


def base_char(name, char):
    """The letter a glyph draws: its own character, or for a stylistic alternate such as a.ss02 the letter it replaces."""
    stem, _, variant = name.partition(".")
    return char or (stem if len(stem) == 1 and variant.startswith("ss") else None)


def pieces(ring):
    """A contour as [(start, control or None, end)], plain points."""
    pts, on = ring
    return [(s[0], None if c is None else c[0], e[0]) for s, c, e in segments(pts[None], on)]


def turn(u, v):
    return math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))


def inside(polys, own, p):
    """Whether a point lies inside a contour other than its own, further in than a unit: it does not show there."""
    winding = 0
    for k, poly in enumerate(polys):
        if k == own:
            continue
        a, b = poly, np.roll(poly, -1, 0)
        up = (a[:, 1] <= p[1]) & (b[:, 1] > p[1])
        down = (a[:, 1] > p[1]) & (b[:, 1] <= p[1])
        side = (b[:, 0] - a[:, 0]) * (p[1] - a[:, 1]) - (p[0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        winding += int((up & (side > 0)).sum()) - int((down & (side < 0)).sum())
    return winding != 0


def level_places(rings, polys):
    """Where the outline runs level and turns back: [(x, y, 'flat' or 'round')], once per place."""
    out = []
    for k, ring in enumerate(rings):
        parts = [p for p in pieces(ring) if np.abs(p[2] - p[0]).max() > 0.01]
        for i, (s, c, e) in enumerate(parts):
            if c is None and abs(e[1] - s[1]) < 0.01 and abs(e[0] - s[0]) >= FLAT:
                if not inside(polys, k, (s + e) / 2):
                    out.append((*((s + e) / 2), "flat"))
            n = parts[(i + 1) % len(parts)]
            if c is None or n[1] is None:
                continue
            if max(np.linalg.norm(e - s), np.linalg.norm(n[2] - n[0])) < LENGTH:
                continue  # a corner's rounding
            before, after = e - c, n[1] - e
            if abs(before[1]) < 0.6 and abs(after[1]) < 0.6 and before[0] * after[0] > 0 and (c[1] - s[1]) * (n[2][1] - n[1][1]) < 0:
                if not inside(polys, k, e):
                    out.append((*e, "round"))
    return out


def straight_edges(rings, polys):
    """Straight edges that show: [(start, end)]."""
    return [(s, e) for k, ring in enumerate(rings) for s, c, e in pieces(ring)
            if c is None and np.linalg.norm(e - s) >= FLAT and not inside(polys, k, (s + e) / 2)]


def pairs_across(edges, axis, slant):
    """Thicknesses between facing parallel edges: stems for axis 0, bars for axis 1. [(thickness, x, y)]. A stem is
    longer than it is thick, so the head and foot of a stem do not pass for a bar.
    Ink lies to the right of the direction of travel, so a stem runs up on its left and down on its right."""
    lean = lambda p: p[0] - p[1] * slant if axis == 0 else p[1]
    along = 1 - axis
    out = []
    ups, downs = [], []
    for s, e in edges:
        if abs(lean(e) - lean(s)) > OFF or abs(e[along] - s[along]) < 3 * FLAT:
            continue
        rising = e[along] > s[along]
        (ups if rising else downs).append(((lean(s) + lean(e)) / 2, *sorted((s[along], e[along]))))
    near, far = (ups, downs) if axis == 0 else (downs, ups)
    if axis == 0:  # a stem that an arch leaves is drawn a little thinner above the join: its longest edge says how thick it is
        near, far = ([e for e in side if not any(abs(e[0] - f[0]) < FLAT and f[2] - f[1] > e[2] - e[1] for f in side)]
                     for side in (near, far))
    for a, lo, hi in near:
        best = None
        for b, lo2, hi2 in far:
            shared = min(hi, hi2) - max(lo, lo2)
            if b > a and shared > 2 * FLAT and (best is None or b < best[0] - FLAT or
                                                (b < best[0] + FLAT and shared > best[2])):
                best = (b, (max(lo, lo2) + min(hi, hi2)) / 2, shared)
        if best and best[0] - a < 1.5 * (hi - lo):
            mid = (a + best[0]) / 2
            out.append((best[0] - a, *((mid + best[1] * slant, best[1]) if axis == 0 else (best[1], mid))))
    return out


def common(values):
    """The value most of a family's stems share: the middle of the fullest three-unit window."""
    if len(values) < 3:
        return []
    values, out = sorted(values), []
    while len(values) >= 3:
        full = max(values, key=lambda v: sum(abs(v - w) <= STEM_ON for w in values))
        same = [w for w in values if abs(full - w) <= STEM_ON]
        if len(same) < 3:
            break
        out.append(float(np.median(same)))
        values = [w for w in values if abs(w - full) > STEM_NEAR * full]
    return out


def build_mask(sheet):
    """The lines and widths of one weight: {kind: {"flat": [y], "round": [y], "stem": [w], "bar": [w]}}."""
    s = sheet.span
    lines = {
        "small": {"flat": [0.0, s("x")[1], s("l")[1], s("p")[0]], "round": [s("o")[0], s("o")[1], s("f")[1], s("g")[0]]},
        "caps": {"flat": [0.0, s("H")[1]], "round": [*s("O")]},
        "figures": {"flat": [0.0, s("1")[1]], "round": [*s("0")]},
    }
    for kind, chars in (("small", SMALL), ("caps", CAPS), ("figures", FIGURES)):
        stems, bars = [], []
        for ch in chars:
            rings = sheet.rings(sheet.cmap[ord(ch)])
            edges = straight_edges(rings, [flatten(segments(p[None], on))[0] for p, on in rings])
            stems += [t for t, _, _ in pairs_across(edges, 0, sheet.slant)]
            bars += [t for t, _, _ in pairs_across(edges, 1, sheet.slant)]
        lines[kind] |= {"stem": common(stems), "bar": common(bars)}
    return lines


def slight(value, targets, on, near):
    """The line that `value` nearly meets, or None when it is on one or near none."""
    if not targets or min(abs(value - t) for t in targets) <= on:
        return None
    best = min(targets, key=lambda t: abs(value - t))
    return best if abs(value - best) <= near(best) else None


def give(u, v, off):
    """Degrees that rounding can turn the corner between two lines by, when it moves their far ends by `off` units."""
    return sum(math.degrees(math.atan(off / max(1.0, float(np.linalg.norm(w))))) for w in (u, v))


def bends(ring):
    """The turning of a contour in order: [(degrees, x, y, 'curve', 'joint' or 'corner', slack, length)]. Slack is how
    much of the turn the rounding of its points explains."""
    parts = [p for p in pieces(ring) if np.linalg.norm(p[2] - p[0]) > 0.7]
    out = []
    for i, (s, c, e) in enumerate(parts):
        n = parts[(i + 1) % len(parts)]
        if c is not None and min(np.linalg.norm(c - s), np.linalg.norm(e - c)) > 0.7:
            out.append((turn(c - s, e - c), *((s + 2 * c + e) / 4), "curve", give(c - s, e - c, 0.5), float(np.linalg.norm(e - s))))
        leave = e - (c if c is not None and np.linalg.norm(e - c) > 0.7 else s)
        go = (n[1] if n[1] is not None and np.linalg.norm(n[1] - n[0]) > 0.7 else n[2]) - n[0]
        curved = c is not None or n[1] is not None
        out.append((turn(leave, go), *e, "joint" if curved else "corner", give(leave, go, 0.75), 0.0))
    return out


def check(job):
    """Every fault of one glyph at one weight: [(check, x, y, note)]."""
    family, name, char, kind, sheet_rings, mask, slant = job
    rings = sheet_rings
    polys = [flatten(segments(p[None], on))[0] for p, on in rings]
    out = []
    if kind:
        lines = mask[kind]
        both = lines["flat"] + lines["round"]
        for x, y, how in level_places(rings, polys):
            hit = slight(y, lines["flat"], ON, lambda t: NEAR) if how == "flat" else slight(y, both, ROUND_ON, lambda t: NEAR)
            if hit is not None and (how == "round" or slight(y, both, ON, lambda t: NEAR) is not None):
                out.append(("line", x, y, f"{y - hit:+.0f} from {hit:.0f}"))
    edges = straight_edges(rings, polys)
    for s, e in edges:
        dx, dy = e - s
        long = max(abs(dx), abs(dy))
        lean = dx - dy * slant
        x, y = (s + e) / 2
        if 0.01 < abs(dy) <= OFF and abs(dx) > 4 * abs(dy) and long > 2 * FLAT:
            out.append(("level", x, y, f"{abs(dy):.0f} off level over {long:.0f}"))
        elif abs(dy) > 2 * FLAT and (0.01 if not slant else SLANT_ON) < abs(lean) <= OFF * (1.5 if slant else 1):
            out.append(("level", x, y, f"{lean:+.1f} off {'the slant' if slant else 'upright'} over {long:.0f}"))
    if kind:
        for axis, what in ((0, "stem"), (1, "bar")):
            for t, x, y in pairs_across(edges, axis, slant) if (char or name[0]) not in CROWDED else ():
                hit = slight(t, lines[what], max(STEM_ON, STEM_SHARE * t), lambda w: STEM_NEAR * w)
                if hit is not None:
                    out.append((what, x, y, f"{t:.0f} wide, not {hit:.0f}"))
    for k, ring in enumerate(rings):
        for s, c, e in pieces(ring):
            d = float(np.linalg.norm(e - s))
            if c is None and 0.01 < d < SPECK and not inside(polys, k, (s + e) / 2):
                out.append(("speck", *e, f"{d:.1f} long"))
        run = bends(ring)
        for deg, x, y, what, slack, _ in run:
            if what == "joint" and KINK + slack < abs(deg) < CORNER and not inside(polys, k, (x, y)):
                out.append(("kink", x, y, f"{abs(deg):.0f}°"))
            if what != "curve" and abs(deg) > SPUR and not inside(polys, k, (x, y)):
                out.append(("spur", x, y, "doubles back"))
        # runs of turning one way, with corners ending a run
        groups = []
        for deg, x, y, what, slack, long in run:
            if what != "curve" and abs(deg) >= CORNER:
                groups.append([0.0, x, y, 0.0, True, 0.0, 0.0])
                continue
            if what == "joint" and abs(deg) <= slack or abs(deg) < 0.3:
                continue
            if groups and not groups[-1][4] and groups[-1][0] * deg > 0:
                g = groups[-1]
                if abs(deg) > g[3]:
                    g[1], g[2], g[3], g[6] = x, y, abs(deg), slack
                g[0] += deg
                g[5] += long
            else:
                groups.append([deg, x, y, abs(deg), False, long, slack])
        n = len(groups)
        for i in range(n if n > 2 else 0):
            before, here, after = groups[i - 1], groups[i], groups[(i + 1) % n]
            if here[4] or before[4] or after[4] or here[5] < LENGTH:
                continue
            if max(WAVE, here[6]) < abs(here[0]) < SWELL and abs(before[0]) > SWELL and abs(after[0]) > SWELL \
                    and not inside(polys, k, (here[1], here[2])):
                out.append(("wave", here[1], here[2], f"{abs(here[0]):.0f}°"))
    if char and char in SYMMETRIC.get(family, "") and not slant:
        outer = [q for q in polys if np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < 0]
        pts = np.concatenate(outer)  # a round's counter leans with the pen (see stress.py)
        middle = (pts[:, 0].min() + pts[:, 0].max()) / 2
        worst = (0.0, 0.0, 0.0)
        for poly in outer:
            for x, y in poly:
                near = min(edge_distance(q, np.array([2 * middle - x, y])) for q in outer)
                if near > worst[0]:
                    worst = (near, x, y)
        if worst[0] > MIRROR:
            out.append(("mirror", worst[1], worst[2], f"{worst[0]:.0f} off its other half"))
    return out


def edge_distance(poly, p):
    a, b = poly, np.roll(poly, -1, 0)
    d = b - a
    t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
    return float(np.linalg.norm(a + d * t[:, None] - p, axis=1).min())


def draw(path, title, rings, mask, kind, faults):
    """One glyph over the mask as SVG: guide lines, outline, on-curve points filled, control points open, faults ringed."""
    pts = np.concatenate([p for p, _ in rings])
    x0, x1 = pts[:, 0].min() - 80, pts[:, 0].max() + 80
    y0, y1 = min(-220, pts[:, 1].min() - 40), max(780, pts[:, 1].max() + 40)
    d = ""
    for ring in rings:
        parts = pieces(ring)
        d += f"M{parts[0][0][0]:g} {-parts[0][0][1]:g}"
        for s, c, e in parts:
            d += f"L{e[0]:g} {-e[1]:g}" if c is None else f"Q{c[0]:g} {-c[1]:g} {e[0]:g} {-e[1]:g}"
        d += "Z"
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:g} {-y1:g} {x1 - x0:g} {y1 - y0:g}" width="700">',
           f"<title>{title}</title>", '<rect x="-9999" y="-9999" width="19999" height="19999" fill="#fff"/>']
    for how, colour in (("flat", "#3b82f6"), ("round", "#93c5fd")):
        for y in (mask[kind][how] if kind else [0.0]):
            out.append(f'<path d="M{x0:g} {-y:g}H{x1:g}" stroke="{colour}" stroke-width="1"/>')
    out.append(f'<path d="{d}" fill="#0002" stroke="#111" stroke-width="1.5"/>')
    for p, on in rings:
        for (x, y), o in zip(p, on):
            out.append(f'<circle cx="{x:g}" cy="{-y:g}" r="3" fill="{"#111" if o else "#fff"}" stroke="#111"/>')
    for n, (what, x, y, note) in enumerate(faults):
        out.append(f'<circle cx="{x:g}" cy="{-y:g}" r="14" fill="none" stroke="#dc2626" stroke-width="3"/>')
        out.append(f'<text x="{x0 + 8:g}" y="{-y1 + 24 + 22 * n:g}" font-size="18" fill="#dc2626">{what} {note}</text>')
    path.write_text("\n".join(out + ["</svg>"]))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--only", help="families, e.g. Serif,SerifItalic")
    ap.add_argument("--glyphs", help="characters to check")
    ap.add_argument("--svg", type=Path, help="folder for a drawing of each reported glyph")
    args = ap.parse_args()
    total = 0
    for label, rel in FONTS.items():
        if args.only and label not in args.only.split(","):
            continue
        font = TTFont(ROOT / rel)
        slant = math.tan(math.radians(-font["post"].italicAngle))
        weights = MASTERS if "fvar" in font else (400,)
        chars = {}
        for code, name in sorted(font.getBestCmap().items(), reverse=True):
            chars[name] = chr(code)
        jobs, keys, masks = [], [], {}
        for w in weights:
            glyf = instantiateVariableFont(TTFont(ROOT / rel), {"wght": w})["glyf"] if "fvar" in font else font["glyf"]
            sheet = Sheet(font, glyf, slant)
            masks[w] = build_mask(sheet)
            for name in font.getGlyphOrder():
                char = chars.get(name)
                if glyf[name].numberOfContours <= 0 or (args.glyphs and (not char or char not in args.glyphs)):
                    continue
                if char and len(unicodedata.normalize("NFD", char)) > 1:
                    continue
                keys.append((name, w))
                jobs.append((label.removesuffix("Italic"), name, char, kind_of(name, base_char(name, char)), sheet.rings(name), masks[w], slant))
        with Pool() as pool:
            found = pool.map(check, jobs, chunksize=8)
        rows, kinds = defaultdict(list), Counter()
        for (name, w), job, faults in zip(keys, jobs, found):
            for what, x, y, note in faults:
                rows[(what, chars.get(name, name), x // 12, y // 12)].append((w, round(x), round(y), note))
            if faults and args.svg:
                args.svg.mkdir(parents=True, exist_ok=True)
                draw(args.svg / f"{label}-{name}-{w}.svg", f"{label} {name} {w}", job[4], job[5], job[3], faults)
        for (what, *_), at in rows.items():
            kinds[what] += len(at)
        total += sum(kinds.values())
        print(f"{label}: {sum(kinds.values())} faults" + (f" ({', '.join(f'{v} {k}' for k, v in kinds.most_common())})" if kinds else ""))
        for (what, glyph, *_), at in sorted(rows.items(), key=lambda r: (r[0][0], r[0][1])):
            for w, x, y, note in at:
                print(f"  {what:7} {glyph:8} wght {w:4}  at {x},{y}  {note}")
        sys.stdout.flush()
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
