#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "numpy", "brotli==1.2.1"]
# ///
"""Audit Compose letter by letter, then score it against reading typefaces installed on this Mac.

Writes proof/audit.json. Reference fonts are only read to take measurements; nothing is copied or shipped.

How bias is kept out (all of it is in this file, and none of it was changed after seeing results):
- One pipeline measures every font: same code, same test strings, same regular-weight static instance.
- Lengths are divided by the font's own x-height, so no font wins by being drawn bigger. (Comparing at the same
  point size is unreliable for exactly that reason.)
- Weights below are fixed up front. A sensitivity run redraws them at random and reports how rank moves.
- Metrics with an objective direction (fewer collisions, steadier stems) are ranked by percentile among the
  references. Metrics with no direction (x-height, contrast, width) are scored by distance from the references'
  middle half, because "best" there is taste. Compose is never part of the distribution it is scored against,
  and a reference is never scored against itself.
- Serif and sans are compared like for like (own class), and the overall table is shown too.
- Metrics Compose was tuned for in this project are marked `tuned`, and the score is also given without them.
- Two supplementary confusables measures were added after the declared results were seen, to answer two limits of
  the declared one (see `distinct`): `confusables_cell` places letters in their cell instead of measuring each from
  its own left edge, and `confusables_ink` counts the ink in each row, so interior strokes such as a zero's slash
  count. They are reported under `supplementary` and in their own printed table. They never enter `scores`.
- Popularity is not evidence of readability. The reference list is "widely used for long reading and installed
  here", not a ranking of love. Fonts not installed here (Bookerly, Literata, Caecilia) cannot be measured.

Run from the repo root with `bun run --cwd packages/fonts audit`, after `bun run build`.
"""
import json
import math
import os
import random
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTCollection, TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "proof" / "audit.json"
WORK = Path(tempfile.mkdtemp(prefix="compose-audit-"))
SEARCH = [Path("/System/Library/Fonts"), Path("/System/Library/Fonts/Supplemental"), Path("/Library/Fonts")]

# --- Declared before measuring ---------------------------------------------------------------------------
WEIGHTS = {  # category weights, out of 100
    "integrity": 20, "spacing": 20, "legibility": 15, "consistency": 15,
    "figures": 10, "features": 10, "reading": 10,
}
REFERENCES = [  # (family, class, [file names], regular-style names)
    ("Georgia", "serif", ["Georgia.ttf"]), ("Charter", "serif", ["Charter.ttc"]),
    ("Iowan Old Style", "serif", ["Iowan Old Style.ttc"]), ("Palatino", "serif", ["Palatino.ttc"]),
    ("Athelas", "serif", ["Athelas.ttc"]), ("Baskerville", "serif", ["Baskerville.ttc"]),
    ("Hoefler Text", "serif", ["Hoefler Text.ttc"]), ("Times New Roman", "serif", ["Times New Roman.ttf"]),
    ("Seravek", "sans", ["Seravek.ttc"]), ("SF Pro", "sans", ["SFNS.ttf"]), ("Verdana", "sans", ["Verdana.ttf"]),
    ("Helvetica Neue", "sans", ["HelveticaNeue.ttc"]), ("Avenir", "sans", ["Avenir.ttc"]),
    ("Gill Sans", "sans", ["GillSans.ttc"]), ("Tahoma", "sans", ["Tahoma.ttf"]),
    ("Trebuchet MS", "sans", ["Trebuchet MS.ttf"]),
    ("Menlo", "mono", ["Menlo.ttc"]), ("SF Mono", "mono", ["SFNSMono.ttf"]), ("Monaco", "mono", ["Monaco.ttf"]),
    ("Courier New", "mono", ["Courier New.ttf"]), ("Andale Mono", "mono", ["Andale Mono.ttf"]),
    ("PT Mono", "mono", ["PTMono.ttc"]),
]


def group(cls):
    """Monospaced faces are only measured against each other: a fixed advance changes what spacing means."""
    return "mono" if cls == "mono" else "text"
TUNED = {"adv_xh", "contrast", "tilt", "mouth", "xh_cap"}  # things Compose was shaped toward in this project
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
MARKS = ".,:;!?'\"()-&@#$%"
KERN = ("AV AW AT AY LT LV LY LW PA P. P, FA F. TA TO Ta Te To Tr Ts Tu Tw Ty VA Va Ve Vo WA Wa We Wo YA Ya Ye Yo Yu "
        "RT RV KO LO r. r, ky yo ye y. w. v. wa va ov ox xo f? f! rv").split()
FSTRINGS = ["ff", "fi", "fl", "fj", "ffi", "ffl", "fb", "fh", "fk", "ft", "f?", "f!", "f)", "f'", 'f"', "f,", "f.", "f:", "ij"]
EXTREMA_TOL = 10  # a curve whose far point is more than 1% of the em from any point on the outline lacks an extremum
DEPTH = 0.5  # optical gaps are measured down to half an x-height into the space; farther than that does not count
ROWS = np.arange(-300, 901, 5.0)


# --- Outlines ---------------------------------------------------------------------------------------------
class FlatPen(BasePen):
    def __init__(self, gs):
        super().__init__(gs)
        self.contours, self.cur = [], None

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, a, b, c):
        p = self._getCurrentPoint()
        for i in range(1, 9):
            t = i / 8
            u = 1 - t
            self.cur.append((u**3 * p[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t**3 * c[0],
                             u**3 * p[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t**3 * c[1]))

    def _closePath(self):
        if self.cur:
            self.contours.append(self.cur)
        self.cur = None

    _endPath = _closePath


class Face:
    def __init__(self, label, cls, path):
        self.label, self.cls, self.path = label, cls, str(path)
        self.font = TTFont(path)
        self.upem = self.font["head"].unitsPerEm
        self.k = 1000 / self.upem
        self.gs, self.cmap, self.order = self.font.getGlyphSet(), self.font.getBestCmap(), self.font.getGlyphOrder()
        self._o, self._s = {}, {}

    def name(self, ch):
        return self.cmap.get(ord(ch))

    def contours(self, g):
        if g not in self._o:
            pen = FlatPen(self.gs)
            self.gs[g].draw(pen)
            self._o[g] = [np.array(c, dtype=float) * self.k for c in pen.contours if len(c) > 2]
        return self._o[g]

    def adv(self, g):
        return self.font["hmtx"][g][0] * self.k

    def segs(self, g):
        if g not in self._s:
            parts = [np.hstack([c, np.roll(c, -1, axis=0)]) for c in self.contours(g)]
            self._s[g] = np.vstack(parts) if parts else np.zeros((0, 4))
        return self._s[g]

    def bounds(self, g):
        cs = self.contours(g)
        if not cs:
            return None
        a = np.vstack(cs)
        return a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()

    def ymax(self, ch):
        b = self.bounds(self.name(ch))
        return b[3] if b else float("nan")

    def ymin(self, ch):
        b = self.bounds(self.name(ch))
        return b[1] if b else float("nan")

    def profile(self, g, rows=ROWS):
        """Leftmost and rightmost ink at each row (nan where there is none)."""
        s = self.segs(g)
        if not len(s):
            return np.full(len(rows), np.nan), np.full(len(rows), np.nan)
        x0, y0, x1, y1 = s.T
        y = rows[:, None]
        hit = ((y0 <= y) & (y < y1)) | ((y1 <= y) & (y < y0))
        with np.errstate(divide="ignore", invalid="ignore"):
            xs = x0 + (y - y0) * (x1 - x0) / (y1 - y0)
        left = np.where(hit, xs, np.inf).min(axis=1)
        right = np.where(hit, xs, -np.inf).max(axis=1)
        none = ~hit.any(axis=1)
        left[none] = right[none] = np.nan
        return left, right

    def runs(self, g, at, vertical=False):
        """Lengths of ink along a horizontal line at y=`at` (or a vertical line at x=`at`), in order."""
        s = self.segs(g)
        if vertical:
            s = s[:, [1, 0, 3, 2]]
        x0, y0, x1, y1 = s.T
        hit = ((y0 <= at) & (at < y1)) | ((y1 <= at) & (at < y0))
        with np.errstate(divide="ignore", invalid="ignore"):
            xs = np.sort((x0 + (at - y0) * (x1 - x0) / (y1 - y0))[hit])
        return [(xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)]

    def area(self, g):
        total = 0.0
        for c in self.contours(g):
            x, y = c[:, 0], c[:, 1]
            total += 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)
        return total


def static_instance(font, wght, label):
    """A static regular instance of any font, saved so hb-shape can read it."""
    if "fvar" in font:
        loc = {}
        for ax in font["fvar"].axes:
            loc[ax.axisTag] = max(ax.minValue, min(ax.maxValue, wght)) if ax.axisTag == "wght" else ax.defaultValue
        font = instantiateVariableFont(font, loc, inplace=False)
    path = WORK / (label.replace(" ", "_") + ".ttf")
    font.save(path)
    return path


def find_font(files, family):
    for d in SEARCH:
        p = d / files[0]
        if not p.exists():
            continue
        if p.suffix == ".ttc":
            for f in TTCollection(p).fonts:
                n = f["name"]
                if n.getDebugName(1) == family and n.getDebugName(2) in ("Regular", "Roman", "Book"):
                    return f
            continue
        return TTFont(p)
    return None


def compose_face(family, wght, italic=False):
    stem = f"Compose{family}" + ("-Italic" if italic else "")
    font = TTFont(ROOT / "fonts" / f"Compose{family}" / "variable" / (f"{stem}.ttf" if family == "Mono" else f"{stem}[opsz,wght].ttf"))
    label = f"Compose {family}{' Italic' if italic else ''} {wght}"
    return Face(label, family.lower(), static_instance(font, wght, label))


# --- Shaping ----------------------------------------------------------------------------------------------
def shape(face, text, features=""):
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names", f"--text={text}"]
    if features:
        cmd.append(f"--features={features}")
    out = json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    return [(face.order[g["g"]], g["ax"] * face.k, g.get("dx", 0) * face.k) for g in out]


def gap(face, left, right, advance, lo, hi):
    """Optical gap between two glyphs, in x-heights: mean distance across the rows, each capped at DEPTH."""
    rows = np.arange(lo, hi, 5.0)
    lx, lr = face.profile(left, rows)
    rl, _ = face.profile(right, rows)
    xh = face.xh
    d = rl + advance - lr
    d = np.where(np.isnan(d), DEPTH * xh, np.minimum(d, DEPTH * xh))
    return float(np.mean(np.maximum(d, -DEPTH * xh)) / xh), bool(np.any(d < 0))


PUNCT = ".,?!"
TARGETS = ROOT / "sources" / "kern-targets.json"  # per-pair gap ratios of the references, from kern-targets.py


def kern_gap(face, text, features=""):
    """(optical gap, touching) of a pair the way kerning sees it: over the rows both letters share at body height.
    Two capitals, or a capital and a mark, are read up to cap height; anything with a lowercase letter only up to
    the x-height, so a capital's overhang above a lowercase letter is not taken for space."""
    glyphs = shape(face, text, features)
    if len(glyphs) != 2:
        return None
    (a, adv_a, _), (b, _, _) = glyphs
    tall = text[0].isupper() and (text[1].isupper() or text[1] in PUNCT)
    return gap(face, a, b, adv_a, 0, face.cap if tall else face.xh)


def kern_base(face, lower):
    """The gap a pair is compared with: the geometric mean of n-n and o-o (H-H and O-O for anything with a
    capital), so a font that sets its rounds a little closer or wider than its stems is not read as mis-kerned."""
    bases = face.__dict__.setdefault("_kern_base", {})
    if lower not in bases:
        a, b = ("nn", "oo") if lower else ("HH", "OO")
        bases[lower] = math.sqrt(kern_gap(face, a)[0] * kern_gap(face, b)[0])
    return bases[lower]


def kern_ratio(face, text, features=""):
    """A pair's kerning gap as a share of the font's kern_base."""
    got = kern_gap(face, text, features)
    if got is None:
        return None
    return max(got[0], 0.02) / kern_base(face, text[0].islower() and text[1].islower()), got[1]


def pair_sequence(pairs):
    """One string that contains every pair as neighbours: a walk through every ordered pair of letters, then the
    rest, each pair on its own between spaces."""
    letters = sorted({c for p in pairs for c in p if c.isalpha()})
    todo, walk, stack = {c: list(letters) for c in letters}, [], [letters[0]]
    while stack:
        if todo[stack[-1]]:
            stack.append(todo[stack[-1]].pop())
        else:
            walk.append(stack.pop())
    rest = [p for p in pairs if not (p[0].isalpha() and p[1].isalpha())]
    return "".join(reversed(walk)) + " " + " ".join(rest)


def pair_ratios(face, pairs):
    """Each pair's kern_ratio, from one shaping run (ligatures off, so every letter keeps its own glyph)."""
    text = pair_sequence(pairs)
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names",
           "--features=-liga,-clig,-dlig,-calt,-rlig", f"--text={text}"]
    out = json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    if len(out) != len(text):
        raise ValueError(f"{face.label}: shaping merged glyphs, so the pairs cannot be read off")
    found = {}
    for i in range(len(text) - 1):
        p = text[i:i + 2]
        if p not in pairs or p in found:
            continue
        a, b = face.order[out[i]["g"]], face.order[out[i + 1]["g"]]
        tall = p[0].isupper() and (p[1].isupper() or p[1] in PUNCT)
        got = gap(face, a, b, out[i]["ax"] * face.k, 0, face.cap if tall else face.xh)[0]
        found[p] = max(got, 0.02) / kern_base(face, p[0].islower() and p[1].islower())
    return found


def kern_level(ratios, targets):
    """How much looser (above 0) or tighter than the references a font sets its pairs overall, as the median log
    ratio over every pair with a target, for lowercase pairs and for pairs with a capital apart. Kerning corrects a
    pair's departure from this level, not the level itself: that is the font's own spacing, set by its sidebearings."""
    out = {}
    for lower in (True, False):
        logs = [math.log(r / targets[p]) for p, r in ratios.items()
                if p in targets and (p[0].islower() and p[1].islower()) == lower]
        out[lower] = float(np.median(logs)) if logs else 0.0
    return out


def kern_targets():
    return json.loads(TARGETS.read_text()) if TARGETS.exists() else None


def pair_gap(face, text, features=""):
    glyphs = shape(face, text, features)
    if len(glyphs) != 2:
        return None
    (a, adv_a, _), (b, _, _) = glyphs
    both_lower = text[0].islower() and text[1].islower()
    hi = face.xh if both_lower else face.cap
    return gap(face, a, b, adv_a, 0, hi)


# --- Per-letter audit -------------------------------------------------------------------------------------
def self_crossings(c):
    a, b = c, np.roll(c, -1, axis=0)
    keep = np.linalg.norm(b - a, axis=1) > 1e-6
    a, b = a[keep], b[keep]
    n = len(a)
    if n < 4:
        return 0
    A, B, C, D = a[:, None], b[:, None], a[None], b[None]
    cross = lambda p, q, r: (q[..., 0] - p[..., 0]) * (r[..., 1] - p[..., 1]) - (q[..., 1] - p[..., 1]) * (r[..., 0] - p[..., 0])
    o1, o2, o3, o4 = cross(A, B, C), cross(A, B, D), cross(C, D, A), cross(C, D, B)
    hit = (o1 * o2 < -1e-6) & (o3 * o4 < -1e-6)
    idx = np.arange(n)
    near = np.abs(idx[:, None] - idx[None]) <= 1
    near |= np.abs(idx[:, None] - idx[None]) == n - 1
    return int(np.triu(hit & ~near).sum())


def audit_glyph(face, ch):
    g = face.name(ch)
    flags = []
    if g is None:
        return {"char": ch, "flags": ["missing"]}
    cs = face.contours(g)
    if not cs:
        return {"char": ch, "flags": ["empty"]}
    b = face.bounds(g)
    area = face.area(g)
    if abs(area) < 400:
        flags.append("degenerate")
    areas = [abs(0.5 * np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1])) for c in cs]
    if min(areas) < 40:
        flags.append("stray-contour")
    biggest = max(cs, key=lambda c: abs(0.5 * np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1])))
    signed = 0.5 * np.sum(biggest[:, 0] * np.roll(biggest[:, 1], -1) - np.roll(biggest[:, 0], -1) * biggest[:, 1])
    if sum(self_crossings(c) for c in cs):
        flags.append("self-intersection")
    # Extrema: a curve's far points should be points on the outline, or hinting and interpolation drift.
    if "glyf" in face.font:
        coords, ends, fl = face.font["glyf"][g].getCoordinates(face.font["glyf"])
        if len(ends) == len(cs):
            start, missing = 0, 0
            for end, c in zip(ends, cs):
                pts = np.array(coords[start:end + 1], dtype=float) * face.k
                kinds = [bool(f & 1) for f in fl[start:end + 1]]
                on = [pts[i] for i, k in enumerate(kinds) if k]
                # TrueType leaves the on-curve point between two off-curve points implied: it counts as a point.
                on += [(pts[i] + pts[(i + 1) % len(pts)]) / 2 for i in range(len(pts))
                       if not kinds[i] and not kinds[(i + 1) % len(pts)]]
                on = np.array(on)
                start = end + 1
                for axis, fn in ((0, np.min), (0, np.max), (1, np.min), (1, np.max)):
                    if len(on) and np.min(np.abs(on[:, axis] - fn(c[:, axis]))) > EXTREMA_TOL:
                        missing += 1
            if missing:
                flags.append("extrema")
    lsb, rsb = b[0], face.adv(g) - b[2]
    return {"char": ch, "flags": flags, "signed": signed, "lsb": round(lsb), "rsb": round(rsb), "width": round(face.adv(g)),
            "top": round(b[3]), "bottom": round(b[1])}


def integrity(face, chars=LETTERS + MARKS):
    rows = [audit_glyph(face, ch) for ch in chars]
    # Winding is judged against the font's own majority direction: TrueType and PostScript disagree on which way
    # an outer contour runs, and both render the same.
    signs = [r["signed"] > 0 for r in rows if "signed" in r]
    majority = sum(signs) > len(signs) / 2
    for r in rows:
        if "signed" in r and (r["signed"] > 0) != majority:
            r["flags"].append("winding")
    bad = [r for r in rows if r["flags"]]
    return {"glyphs": len(rows), "flagged": len(bad), "fraction": len(bad) / len(rows),
            "bad": [{"char": r["char"], "flags": r["flags"]} for r in bad], "rows": rows}


# --- Metrics ----------------------------------------------------------------------------------------------
def cv(values):
    values = [v for v in values if v == v and v > 0]
    return float(np.std(values) / np.mean(values)) if len(values) > 1 else float("nan")


def stress(face):
    """Thinnest-direction tilt and thin/thick ratio of the o, from rays out of its centre."""
    g = face.name("o")
    cs = sorted(face.contours(g), key=lambda c: np.ptp(c[:, 0]))
    inner, outer = cs[0], cs[-1]
    cx, cy = inner[:, 0].mean(), inner[:, 1].mean()
    cx, cy = (outer[:, 0].min() + outer[:, 0].max()) / 2, (outer[:, 1].min() + outer[:, 1].max()) / 2

    def hit(poly, theta):
        d = np.array([math.cos(theta), math.sin(theta)])
        a, b = poly, np.roll(poly, -1, axis=0)
        e = b - a
        den = d[0] * e[:, 1] - d[1] * e[:, 0]
        with np.errstate(divide="ignore", invalid="ignore"):
            t = ((a[:, 0] - cx) * e[:, 1] - (a[:, 1] - cy) * e[:, 0]) / den
            u = ((a[:, 0] - cx) * d[1] - (a[:, 1] - cy) * d[0]) / den
        ok = (t > 0) & (u >= 0) & (u <= 1)
        return t[ok].min() if ok.any() else float("nan")

    angles = np.radians(np.arange(0, 360, 2))
    thick = np.array([hit(outer, a) - hit(inner, a) for a in angles])
    folded = (thick[:90] + thick[90:]) / 2  # opposite sides of the o are the same stroke
    ratio = float(np.nanmin(folded) / np.nanmax(folded))
    theta = int(np.nanargmin(folded)) * 2
    tilt = abs(((theta - 90 + 90) % 180) - 90)  # degrees the thin axis leans from vertical
    return ratio, (0.0 if ratio > 0.95 else float(tilt))


def mouth(face, ch):
    g = face.name(ch)
    b = face.bounds(g)
    x = b[0] + 0.9 * (b[2] - b[0])
    r = face.runs(g, x, vertical=True)
    if len(r) < 2:
        return 0.0
    return max(r[i + 1][0] - r[i][1] for i in range(len(r) - 1)) / face.xh


def distinct(face, a, b, in_cell=False):
    """How different two letters' outer outlines are, row by row. By default each letter is measured from its own
    left edge, which suits letters of different widths. in_cell=True keeps each letter where it sits in its cell, which
    is what separates them on the page in a monospaced face (all share one advance)."""
    ga, gb = face.name(a), face.name(b)
    ba, bb = face.bounds(ga), face.bounds(gb)
    rows = np.arange(-300, 901, 10.0)
    la, ra = face.profile(ga, rows)
    lb, rb = face.profile(gb, rows)
    if not in_cell:
        la, ra, lb, rb = la - ba[0], ra - ba[0], lb - bb[0], rb - bb[0]
    miss = np.isnan(la) ^ np.isnan(lb)
    both = ~np.isnan(la) & ~np.isnan(lb)
    d = np.where(miss, 150.0, 0.0)
    d[both] = (np.abs(la[both] - lb[both]) + np.abs(ra[both] - rb[both])) / 2
    return float(np.sum(d) / len(rows) / face.xh * 10)


def distinct_ink(face, a, b):
    """How different two letters are in the ink each row holds, interior strokes included (a slashed zero holds more
    ink than an O in the rows the slash crosses, which outer outlines cannot show). Same scale as distinct()."""
    ga, gb = face.name(a), face.name(b)
    rows = np.arange(-300, 901, 10.0)
    ink = lambda g: np.array([sum(e - s for s, e in face.runs(g, y)) or np.nan for y in rows])
    ia, ib = ink(ga), ink(gb)
    miss = np.isnan(ia) ^ np.isnan(ib)
    both = ~np.isnan(ia) & ~np.isnan(ib)
    d = np.where(miss, 150.0, 0.0)
    d[both] = np.abs(ia[both] - ib[both])
    return float(np.sum(d) / len(rows) / face.xh * 10)


def measure(face):
    f = face
    f.xh, f.cap = f.ymax("x"), f.ymax("H")
    xh, cap = f.xh, f.cap
    m = {"xh": xh, "cap": cap}
    m["xh_em"] = xh / 1000
    m["xh_cap"] = xh / cap
    m["asc_xh"] = f.ymax("l") / xh
    m["desc_xh"] = -f.ymin("p") / xh
    low = "abcdefghijklmnopqrstuvwxyz"
    m["adv_xh"] = float(np.mean([f.adv(f.name(c)) for c in low]) / xh)
    m["o_xh"] = f.adv(f.name("o")) / xh
    # Stems and bars.
    stems = []
    for c in "lnhmurbdpqiL":
        r = f.runs(f.name(c), xh * 0.45)
        if r:
            stems.append(r[0][1] - r[0][0])
    for c in "HIEFKBDPR":
        r = f.runs(f.name(c), cap * 0.62)
        if r:
            stems.append(r[0][1] - r[0][0])
    mid = lambda g, x: (lambda r: (r[len(r) // 2][1] - r[len(r) // 2][0]) if r else float("nan"))(f.runs(f.name(g), x, vertical=True))
    bars = []
    for c in "H":
        b = f.bounds(f.name(c))
        bars.append(mid(c, (b[0] + b[2]) / 2))
    for c in "e":
        b = f.bounds(f.name(c))
        r = f.runs(f.name(c), (b[0] + b[2]) / 2, vertical=True)
        if len(r) >= 3:
            bars.append(r[1][1] - r[1][0])
    for c in "TEz":  # E's stem and serifs fill the left of its box, so its bottom bar is read to the right of them
        b = f.bounds(f.name(c))
        r = f.runs(f.name(c), b[0] + (0.65 if c == "E" else 0.3) * (b[2] - b[0]), vertical=True)
        if r:
            bars.append(r[-1][1] - r[-1][0])
    stems = [s for s in stems if s == s]
    bars = [b for b in bars if b == b]
    m["stem_xh"] = float(np.median(stems) / xh)
    m["bar_xh"] = float(np.median(bars) / xh)
    m["contrast"] = m["bar_xh"] / m["stem_xh"]
    m["stem_cv"], m["bar_cv"] = cv(stems), cv(bars)
    # Heights.
    flat_x = [f.ymax(c) for c in "xvwz"]
    flat_c = [f.ymax(c) for c in "HEFTILZ"]
    flat_a = [f.ymax(c) for c in "bdhkl"]
    m["flat_dev"] = float(max(np.ptp(flat_x), np.ptp(flat_c), np.ptp(flat_a)) / xh)
    m["overshoot_x"] = float((np.mean([f.ymax(c) for c in "oce"]) - np.mean(flat_x)) / xh)
    m["overshoot_cap"] = float((np.mean([f.ymax(c) for c in "OCG"]) - np.mean(flat_c)) / xh)
    m["base_dev"] = float(np.ptp([f.ymin(c) for c in "HEIxzLTv"]) / xh)
    m["contrast_o"], m["tilt"] = stress(f)
    # Legibility.
    m["mouth"] = float(np.mean([mouth(f, "c"), mouth(f, "e")]))
    pairs = [("I", "l"), ("I", "1"), ("l", "1"), ("O", "0")]
    m["confusables"] = float(np.mean([distinct(f, a, b) for a, b in pairs]))
    m["confusable_each"] = {a + b: round(distinct(f, a, b), 3) for a, b in pairs}
    # Supplementary, never scored: the same pairs placed in their cell (monospaced faces only) and by row ink.
    cell = f.cls == "mono"
    m["confusables_cell"] = float(np.mean([distinct(f, a, b, in_cell=True) for a, b in pairs])) if cell else None
    m["confusable_cell_each"] = {a + b: round(distinct(f, a, b, in_cell=True), 3) for a, b in pairs} if cell else None
    m["confusables_ink"] = float(np.mean([distinct_ink(f, a, b) for a, b in pairs]))
    m["confusable_ink_each"] = {a + b: round(distinct_ink(f, a, b), 3) for a, b in pairs}
    # Spacing rhythm.
    lc_straight, lc_round = "nhmulib", "oce"
    pairs_lc = [a + b for a in lc_straight for b in lc_straight] + [a + b for a in lc_straight for b in "o"] + \
               [a + b for a in "o" for b in lc_straight] + ["oo"]
    pairs_uc = [a + b for a in "HIEL" for b in "HIEL"] + ["HO", "OH", "OO", "IO", "OI"]
    lc = [pair_gap(f, p)[0] for p in pairs_lc]
    uc = [pair_gap(f, p)[0] for p in pairs_uc]
    m["rhythm_lc"], m["rhythm_uc"] = float(np.std(lc) / np.mean(lc)), float(np.std(uc) / np.mean(uc))
    m["gap_lc"], m["gap_uc"] = float(np.mean(lc)), float(np.mean(uc))
    # Kerning: how far each listed pair sits from the gap that well-spaced fonts of the same class give it (the median
    # of the references; 1 if there is no table), as a ratio of the font's own kern_base, once the font's overall
    # level (kern_level: how loose or tight it sets everything) is taken out.
    targets = (kern_targets() or {}).get(f.cls if f.cls in ("serif", "sans") else "sans", {})
    level = kern_level(pair_ratios(f, set(targets)), targets) if targets else {True: 0.0, False: 0.0}
    resid, hits, kerned, per_pair = [], 0, 0, {}
    for p in KERN:
        if f.name(p[0]) is None or f.name(p[1]) is None:
            continue
        got, raw = kern_ratio(f, p), kern_ratio(f, p, "-kern")
        if got is None:
            continue
        ratio, touching = got
        resid.append(abs(math.log(ratio / targets.get(p, 1.0)) - level[p[0].islower() and p[1].islower()]))
        hits += int(touching)
        kerned += int(raw is not None and abs(raw[0] - ratio) * kern_base(f, p[0].islower() and p[1].islower()) * xh > 4)
        per_pair[p] = round(ratio, 2)
    m["kern_resid"], m["kern_collisions"] = float(np.mean(resid)), hits
    m["kern_applied"] = kerned / len(resid)
    m["kern_pairs"] = per_pair
    # Features and ligatures.
    tags = set()
    for table in ("GSUB", "GPOS"):
        if table in f.font and f.font[table].table.FeatureList:
            tags |= {r.FeatureTag for r in f.font[table].table.FeatureList.FeatureRecord}
    m["tags"] = sorted(tags)
    want = {"kern": 3, "liga": 1, "tnum": 2, "pnum": 1, "onum": 1, "lnum": 1, "case": 1, "frac": 1, "zero": 1,
            "ccmp": 1, "locl": 0.5, "sups": 0.5, "ss01": 0.5, "calt": 0.5, "mark": 1}
    m["capability"] = sum(w for t, w in want.items() if t in tags) / sum(want.values())
    clash = 0
    for s in FSTRINGS:
        if any(f.name(ch) is None for ch in s):
            continue
        glyphs = shape(f, s)
        pos = 0.0
        for (a, adv_a, dx), (b, _, _) in zip(glyphs, glyphs[1:]):
            lr = f.profile(a)[1]
            rl = f.profile(b)[0] + pos + adv_a
            ov = (rl - lr) < -4
            clash += int(np.nansum(ov) >= 2)
            pos += adv_a
    m["f_clashes"] = clash
    m["f_strings"] = len(FSTRINGS)
    ligs = shape(f, "fi")
    m["has_liga"] = len(ligs) == 1
    cps = set(f.cmap)
    ranges = list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + list(range(0x100, 0x180)) + \
        [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2022, 0x20AC, 0x2122, 0x2192, 0x00D7, 0x2212, 0x2044]
    m["coverage"] = sum(c in cps for c in ranges) / len(ranges)
    # Figures.
    digits = "0123456789"
    default = shape(f, digits)
    tab = shape(f, digits, "tnum")
    widths = [a for _, a, _ in default]
    tw = [a for _, a, _ in tab]
    m["figures_default"] = "tabular" if np.ptp(widths) < 1 else "proportional"
    m["tab_ok"] = bool(np.ptp(tw) < 1 and ("tnum" in tags or np.ptp(widths) < 1))
    m["prop_ok"] = bool(np.ptp(widths) > 1 or "pnum" in tags)
    tops = [f.ymax(d) for d in digits]
    m["fig_top_std"] = float(np.std(tops) / xh)
    m["fig_vs_cap"] = float(abs(np.mean(tops) - cap) / xh)
    dens = lambda cs: np.mean([abs(f.area(f.name(c))) / (f.adv(f.name(c)) * cap) for c in cs])
    m["fig_ink"] = float(abs(math.log(dens(digits) / dens("HEILTZNMUBDPRK"))))
    m["fig_old"] = "onum" in tags
    m["fig_lining"] = "lnum" in tags or np.ptp(tops) < 0.2 * cap
    return m


# --- Scoring ----------------------------------------------------------------------------------------------
def percentile(value, others, higher_better):
    others = [o for o in others if o == o]
    if not others or value != value:
        return 0.0
    beat = sum((value > o if higher_better else value < o) + 0.5 * (value == o) for o in others)
    return 100 * beat / len(others)


def band(value, others):
    """100 inside the references' middle half, falling to 0 one inter-quartile range outside it."""
    others = sorted(o for o in others if o == o)
    q1, q3 = np.percentile(others, 25), np.percentile(others, 75)
    width = max(q3 - q1, 1e-9)
    dist = max(q1 - value, value - q3, 0)
    return max(0.0, 100 * (1 - dist / width))


ITEMS = {  # category -> [(metric, how, weight, direction)]; "pct" ranks, "band" fits, "flag" is a share in 0..1
    "integrity": [("int_fraction", "pct", 1, False)],
    "spacing": [("rhythm", "pct", 4, False), ("kern_resid", "pct", 4, False), ("kern_collisions", "pct", 2, False)],
    "legibility": [("confusables", "pct", 5, True), ("mouth", "pct", 3, True)],
    "consistency": [("stem_cv", "pct", 3, False), ("bar_cv", "pct", 2, False), ("flat_dev", "pct", 2, False),
                    ("base_dev", "pct", 1, False), ("overshoot", "band", 2, None)],
    "figures": [("tab_ok", "flag", 2, True), ("prop_ok", "flag", 1, True), ("fig_top_std", "pct", 2, False),
                ("fig_ink", "pct", 2, False), ("fig_old", "flag", 1, True), ("fig_lining", "flag", 1, True)],
    "features": [("capability", "flag", 4, True), ("f_ok", "flag", 4, True), ("coverage", "flag", 2, True)],
    "reading": [("xh_em", "band", 2, None), ("adv_xh", "band", 2, None), ("stem_xh", "band", 2, None),
                ("contrast", "band", 2, None), ("asc_xh", "band", 1, None), ("desc_xh", "band", 1, None),
                ("xh_cap", "band", 1, None), ("tilt", "band", 1, None)],
}


def derived(m, integ):
    m = dict(m)
    m["int_fraction"] = integ["fraction"]
    m["rhythm"] = (m["rhythm_lc"] + m["rhythm_uc"]) / 2
    m["overshoot"] = (m["overshoot_x"] + m["overshoot_cap"]) / 2
    m["f_ok"] = 1 - m["f_clashes"] / m["f_strings"] if m["has_liga"] else 1 - 2 * m["f_clashes"] / m["f_strings"]
    m["f_ok"] = max(0.0, m["f_ok"])
    for k in ("tab_ok", "prop_ok", "fig_old", "fig_lining"):
        m[k] = float(bool(m[k]))
    return m


def score(subject, pool, weights=None, skip=frozenset()):
    """Category scores 0..100 for `subject` against the `pool` of reference metric dicts."""
    weights = weights or WEIGHTS
    cats = {}
    for cat, items in ITEMS.items():
        got, total = 0.0, 0.0
        for metric, how, w, higher in items:
            if metric in skip:
                continue
            others = [p[metric] for p in pool]
            v = subject[metric]
            s = {"pct": lambda: percentile(v, others, higher), "band": lambda: band(v, others),
                 "flag": lambda: 100 * v}[how]()
            got += w * s
            total += w
        cats[cat] = got / total if total else float("nan")
    live = {c: w for c, w in weights.items() if cats[c] == cats[c]}
    overall = sum(cats[c] * w for c, w in live.items()) / sum(live.values())
    return cats, overall


def main():
    faces = {}
    for family, cls, files in REFERENCES:
        font = find_font(files, family)
        if font is None:
            print(f"skipped {family}: not installed")
            continue
        label = family
        faces[label] = Face(label, cls, static_instance(font, 400, label))
    refs = list(faces)
    compose = {"Compose Sans": compose_face("Sans", 400), "Compose Serif": compose_face("Serif", 400),
               "Compose Mono": compose_face("Mono", 400)}
    result = {"weights": WEIGHTS, "references": refs, "letters": {}, "metrics": {}, "scores": {}}

    # Letter-by-letter audit of every Compose face and weight.
    audits = {}
    for fam in ("Sans", "Serif", "Mono"):
        for w in (100, 250, 400, 700, 950) if fam != "Mono" else (400,):
            audits[f"{fam} {w}"] = integrity(compose_face(fam, w))
        if fam != "Mono":
            for w in (100, 400, 950):
                audits[f"{fam} Italic {w}"] = integrity(compose_face(fam, w, italic=True))
    result["letters"] = {k: {kk: vv for kk, vv in v.items() if kk != "rows"} for k, v in audits.items()}
    # Sidebearing outliers per family at wght 400, within each letter class.
    out = {}
    for fam in ("Sans", "Serif", "Mono"):
        rows = {r["char"]: r for r in audits[f"{fam} 400"]["rows"] if "lsb" in r}
        flagged = []
        for cls, chars in (("lowercase", "abcdefghijklmnopqrstuvwxyz"), ("capitals", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
                           ("figures", "0123456789")):
            for side in ("lsb", "rsb"):
                vals = np.array([rows[c][side] for c in chars if c in rows], dtype=float)
                med = np.median(vals)
                mad = np.median(np.abs(vals - med)) or 1
                for c in chars:
                    if c in rows and abs(rows[c][side] - med) / (1.4826 * mad) > 3:
                        flagged.append({"char": c, "side": side, "value": rows[c][side], "median": float(med)})
        out[fam] = flagged
    result["sidebearing_outliers"] = out

    for label, face in {**faces, **compose}.items():
        print("measuring", label)
        integ = integrity(face)
        result["metrics"][label] = derived(measure(face), integ)
        result["metrics"][label]["class"] = face.cls
    metrics = result["metrics"]

    def table(skip=frozenset(), weights=None):
        rows = {}
        for label in metrics:
            peers = [r for r in refs if r != label and group(metrics[r]["class"]) == group(metrics[label]["class"])]
            pool = [metrics[r] for r in peers if metrics[r]["class"] == metrics[label]["class"]]
            wide = [metrics[r] for r in peers]
            # Objective metrics rank against everyone; taste metrics fit against the same class.
            cats, overall = {}, None
            cats_w, _ = score(metrics[label], wide, weights, skip)
            cats_c, _ = score(metrics[label], pool, weights, skip)
            for cat in ITEMS:
                cats[cat] = cats_c[cat] if cat == "reading" else cats_w[cat]
            live = weights or WEIGHTS
            overall = sum(cats[c] * live[c] for c in live) / sum(live.values())
            rows[label] = {"categories": cats, "overall": overall}
        return rows

    result["scores"]["declared"] = table()
    result["scores"]["without_tuned"] = table(skip=TUNED)

    # Sensitivity: random weights around the declared ones, and leave-one-reference-out.
    rng = random.Random(7)
    base = list(WEIGHTS)
    ranks = {c: [] for c in compose}
    for _ in range(1000):
        draw = [rng.gammavariate(20 * WEIGHTS[k] / 100, 1) for k in base]
        w = {k: 100 * d / sum(draw) for k, d in zip(base, draw)}
        t = table(weights=w)
        for c in compose:
            same = [l for l in metrics if metrics[l]["class"] == metrics[c]["class"] and l not in compose or l == c]
            order = sorted(same, key=lambda l: -t[l]["overall"])
            ranks[c].append(order.index(c) + 1)
    result["sensitivity"] = {c: {"rank_p5": int(np.percentile(r, 5)), "rank_median": int(np.median(r)),
                                 "rank_p95": int(np.percentile(r, 95)), "of": len([l for l in metrics if metrics[l]["class"] == metrics[c]["class"] and l not in compose]) + 1}
                             for c, r in ranks.items()}
    loo = {c: [] for c in compose}
    for drop in refs:
        keep = [r for r in refs if r != drop]
        for c in compose:
            pool = [metrics[r] for r in keep if group(metrics[r]["class"]) == group(metrics[c]["class"])]
            cls = [metrics[r] for r in keep if metrics[r]["class"] == metrics[c]["class"]]
            cw, _ = score(metrics[c], pool)
            cc, _ = score(metrics[c], cls)
            cats = {k: (cc[k] if k == "reading" else cw[k]) for k in ITEMS}
            loo[c].append(sum(cats[k] * WEIGHTS[k] for k in WEIGHTS) / 100)
    result["leave_one_out"] = {c: {"min": min(v), "max": max(v)} for c, v in loo.items()}
    # Supplementary measures: where each face stands among its own class (share of peers it beats), never scored.
    supplementary = {}
    for key, only in (("confusables_cell", "mono"), ("confusables_ink", None)):
        for label in metrics:
            cls = metrics[label]["class"]
            if only and cls != only:
                continue
            peers = [metrics[r][key] for r in refs if r != label and metrics[r]["class"] == cls]
            supplementary.setdefault(label, {})[key] = {
                "value": metrics[label][key], "beats_peers_pct": percentile(metrics[label][key], peers, True)}
    result["supplementary"] = supplementary
    OUT.write_text(json.dumps(result, indent=1, default=float))
    print("wrote", OUT.relative_to(ROOT))
    print("sensitivity", json.dumps(result["sensitivity"]))
    print("leave-one-out", json.dumps(result["leave_one_out"]))
    for name in ("declared", "without_tuned"):
        print(f"\n== {name}")
        for label, row in sorted(result["scores"][name].items(), key=lambda kv: -kv[1]["overall"]):
            cats = " ".join(f"{k[:4]} {v:5.1f}" for k, v in row["categories"].items())
            print(f"{label:16} {row['overall']:5.1f}  {metrics[label]['class']:5}  {cats}")
    print("\n== supplementary confusables (not scored; higher is more distinct)")
    print(f"{'':16} {'declared':>8} {'in cell':>8} {'by ink':>8}   by ink: Il    I1    l1    O0")
    for label in sorted(metrics, key=lambda l: (metrics[l]["class"], -metrics[l]["confusables_ink"])):
        m = metrics[label]
        if m["class"] != "mono":
            continue
        each = m["confusable_ink_each"]
        print(f"{label:16} {m['confusables']:8.3f} {m['confusables_cell']:8.3f} {m['confusables_ink']:8.3f}   "
              + " ".join(f"{each[k]:5.2f}" for k in ("Il", "I1", "l1", "O0")))


if __name__ == "__main__":
    main()
