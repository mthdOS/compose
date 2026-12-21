#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Raise Compose Mono's figures to cap height.

The base mono draws its figures about 9% shorter than its capitals (flat tops at 648, capitals at 709), so a
column of figures under a line of capitals sits low and light. This pass lifts every figure's top to the matching
capital top (flat tops to the cap height, round tops to the round capitals' top), keeping the baseline and the
bottom overshoot where they are.

A plain vertical scale would make every horizontal stroke 9% heavier than the vertical stems. Instead each figure
is stretched only along the rows where it holds nothing but upright strokes: a row counts as stretchable when its
longest ink run is no wider than a stem. Bars, joins, bowls' shoulders and flags are rows with long runs, so they
move up whole and keep their thickness. The stretch is spread over the stretchable rows by their share, with the
weight easing in and out so the outline's bend stays smooth. Only y coordinates change, so every point keeps its
number and the later passes (stress, softening, fairing) see the same structure as before.

The same pass redraws the `1`'s flag and foot so it stays apart from `I` and `l` now that all three stand cap-tall:
the flag reaches 40 units further left (as far as the zero's left edge) and the foot is trimmed to a narrower base
than the slab feet of `I` and `l`.

Rewrites fonts/ComposeMono/variable/ComposeMono.ttf and its woff2 in place. Safe to run twice: a figure already at
cap height is left alone. Run right after import-base.py (bun run build does it).
"""
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PATH = ROOT / "fonts" / "ComposeMono" / "variable" / "ComposeMono.ttf"
WOFF2 = ROOT / "fonts" / "ComposeMono" / "webfonts" / "ComposeMono-Variable.woff2"

FIGURES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "zero.zero"]
STEP = 2  # rows are sampled every 2 units
FREE = 1.35  # a row stretches freely while its longest run is under this many stems
EASE = 0.5  # and stops stretching entirely this many stems beyond that
EDGE = 12  # rows this close to a figure's top or bottom never stretch, so extremes keep their shape
TOLERANCE = 3  # a figure within this many units of its target is already there

# The base `1` is one contour of 14 points: flag tip (0, 1), the flag's upper curve (2, 3, 4), the top of the stem
# (5, 6), the foot's right end (8, 9) and left end (10, 11), the stem's foot corners (7, 12) and the flag's underside
# (13). ONE_BASE lists points of the base drawing that must still be where the base put them, so a glyph that was
# already redrawn is left alone. ONE_MOVES gives each point's shift in x.
ONE_BASE = {0: (93, 463), 1: (93, 518), 8: (525, 75), 9: (525, 0), 10: (106, 0), 11: (106, 75)}
ONE_MOVES = {0: -40, 1: -40, 2: -24, 3: -10, 8: -35, 9: -35, 10: 40, 11: 40}


class Edges(BasePen):
    """Collects a glyph's outline as straight edges, curves flattened into short segments."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.edges, self.start, self.at = [], None, None

    def _moveTo(self, p):
        self.start = self.at = p

    def _lineTo(self, p):
        self.edges.append((self.at, p))
        self.at = p

    def _qCurveToOne(self, c, p):
        a = self.at
        for i in range(1, 9):
            t = i / 8
            q = tuple((1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * p[k] for k in (0, 1))
            self.edges.append((self.at, q))
            self.at = q

    def _closePath(self):
        if self.at != self.start:
            self.edges.append((self.at, self.start))
        self.at = self.start

    _endPath = _closePath


def outline(glyph_set, name):
    pen = Edges(glyph_set)
    glyph_set[name].draw(pen)
    return pen.edges


def runs(edges, y):
    """Spans of ink along the row at height y (nonzero winding)."""
    crossings = []
    for (x0, y0), (x1, y1) in edges:
        if (y0 <= y < y1) or (y1 <= y < y0):
            crossings.append((x0 + (y - y0) / (y1 - y0) * (x1 - x0), 1 if y1 > y0 else -1))
    crossings.sort()
    spans, winding, begin = [], 0, 0.0
    for x, direction in crossings:
        if winding == 0:
            begin = x
        winding += direction
        if winding == 0:
            spans.append((begin, x))
    return spans


def stem_width(glyph_set, cap):
    """The width of H's left stem, a quarter of the way up."""
    begin, end = runs(outline(glyph_set, "H"), cap / 4)[0]
    return end - begin


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def lift(glyph_set, name, stem, rise):
    """A function mapping an original height to the lifted height for one figure, or None if it has no outline."""
    edges = outline(glyph_set, name)
    ys = [y for e in edges for _, y in e]
    low, high = min(ys), max(ys)
    rows = [low + i * STEP for i in range(int((high - low) / STEP) + 1)]
    weight = []
    for y in rows:
        longest = max((b - a for a, b in runs(edges, y + 0.5)), default=0.0)
        free = 1 - smooth((longest - FREE * stem) / (EASE * stem))
        weight.append(0.0 if y < low + EDGE or y > high - EDGE else free)
    total = sum(weight)
    if total == 0:
        raise SystemExit(f"{name}: no row can stretch")
    shares, running = [], 0.0
    for w in weight:
        shares.append(running / total)
        running += w

    def f(y):
        if y <= low:
            return y
        if y >= rows[-1]:
            return y + rise
        i = int((y - low) / STEP)
        t = (y - rows[i]) / STEP
        a, b = shares[i], shares[min(i + 1, len(shares) - 1)]
        return y + rise * (a + (b - a) * t)

    return f


def redraw_one(font):
    """Lengthen the `1`'s flag and trim its foot. Returns True when it changed the glyph."""
    glyph = font["glyf"]["one"]
    coords = glyph.coordinates
    if any(tuple(coords[i]) != xy for i, xy in ONE_BASE.items()):
        return False
    for i, dx in ONE_MOVES.items():
        x, y = coords[i]
        coords[i] = (x + dx, y)
    glyph.recalcBounds(font["glyf"])
    return True


def raise_figures(font):
    glyf = font["glyf"]
    redrawn = redraw_one(font)
    glyph_set = font.getGlyphSet()  # read after the redraw, so the stretch follows the new flag
    caps = {n: glyf[n] for n in ("H", "O")}
    for g in caps.values():
        g.recalcBounds(glyf)
    cap, round_cap = caps["H"].yMax, caps["O"].yMax
    stem = stem_width(glyph_set, cap)
    tops = {}
    for name in FIGURES:
        glyf[name].recalcBounds(glyf)
        tops[name] = glyf[name].yMax
    flat = min(tops.values())
    rise = cap - flat  # flat-topped figures reach the cap height; round-topped ones keep their overshoot above it
    lifted = []
    for name in FIGURES:
        # a figure whose top is already at a capital's top is done, so a second run changes nothing
        if min(abs(tops[name] - cap), abs(tops[name] - round_cap)) <= TOLERANCE:
            continue
        f = lift(glyph_set, name, stem, rise)
        glyph = glyf[name]
        coords = glyph.coordinates
        for i in range(len(coords)):
            x, y = coords[i]
            coords[i] = (x, round(f(y)))
        glyph.recalcBounds(glyf)
        lifted.append(f"{name} {tops[name]}->{glyph.yMax}")
    if redrawn:
        lifted.append("one flag and foot")
    return lifted


def run():
    font = TTFont(PATH)
    lifted = raise_figures(font)
    if not lifted:
        print(f"{PATH.relative_to(ROOT)}: figures already at cap height")
        return
    for target, flavor in ((PATH, None), (WOFF2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{PATH.relative_to(ROOT)}: raised {', '.join(lifted)}")


if __name__ == "__main__":
    run()
