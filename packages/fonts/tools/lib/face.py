"""One typeface at one weight, and the measuring of its outlines.

A Face can hold any font, Compose or not, TrueType or PostScript. Every length it gives is in units of 1000 per em, so
two fonts can be compared. Most checks go on to divide by `xh`, the height of the x, because a font drawn bigger is not
a better one.
"""
import json
import subprocess
import tempfile
from functools import cached_property
from pathlib import Path

import numpy as np
from fontTools.pens.basePen import BasePen, decomposeQuadraticSegment
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

from tools.lib.fonts import FILES, at_weight, class_of

LOWER, UPPER, FIGURES = "abcdefghijklmnopqrstuvwxyz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789"
MARKS = ".,:;!?'\"()-&@#$%"
CHARACTERS = UPPER + LOWER + FIGURES + MARKS  # what every check that goes letter by letter looks at
ROWS = np.arange(-300, 901, 5.0)
SPECK = 0.7  # units: a piece of outline shorter than this has no direction of its own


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
    def __init__(self, label, cls, path, weight=400):
        self.label, self.cls, self.path, self.weight = label, cls, str(path), weight
        self.font = TTFont(path)
        self.upem = self.font["head"].unitsPerEm
        self.k = 1000 / self.upem
        self.gs, self.cmap, self.order = self.font.getGlyphSet(), self.font.getBestCmap(), self.font.getGlyphOrder()
        self._o, self._s, self._p = {}, {}, {}

    @cached_property
    def xh(self):
        return self.ymax("x")

    @cached_property
    def cap(self):
        return self.ymax("H")

    @cached_property
    def slanted(self):
        return bool(self.font["post"].italicAngle)

    def name(self, ch):
        return self.cmap.get(ord(ch))

    def contours(self, g):
        if g not in self._o:
            pen = FlatPen(self.gs)
            self.gs[g].draw(pen)
            self._o[g] = [np.array(c, dtype=float) * self.k for c in pen.contours if len(c) > 2]
        return self._o[g]

    def curves(self, g):
        """Each contour as its own pieces, [start, control points..., end], before any flattening. Pieces too short to
        see are left out, since the direction of one says nothing."""
        pen = DecomposingRecordingPen(self.gs)
        self.gs[g].draw(pen)
        out, pieces, here, first = [], [], None, None
        for op, args in [*pen.value, ("moveTo", (None,))]:
            points = [None if p is None else np.array(p, float) * self.k for p in args]
            if op == "moveTo" or op in ("closePath", "endPath"):
                if pieces and first is not None and np.linalg.norm(first - here) > SPECK:
                    pieces.append([here, first])
                if pieces:
                    out.append(pieces)
                pieces = []
                if op == "moveTo":
                    here = first = points[0]
                continue
            if op == "qCurveTo" and points[-1] is None:  # a contour with no point on the outline
                start = (points[-2] + points[0]) / 2
                here = first = start
                points[-1] = start
            steps = decomposeQuadraticSegment(points) if op == "qCurveTo" and len(points) > 1 else [points]
            for step in steps:
                piece = [here, *map(np.asarray, step)]
                if np.linalg.norm(piece[-1] - here) > SPECK:
                    pieces.append(piece)
                here = piece[-1]
        return out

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
        """Leftmost and rightmost ink at each row (nan where there is none). The answer is kept: a check of every pair
        asks for the same letters over and over."""
        key = (g, len(rows), rows[0], rows[-1])
        if key not in self._p:
            self._p[key] = self._profile(g, rows)
        return self._p[key]

    def _profile(self, g, rows):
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
        """The stretches of ink, (start, end), along a horizontal line at y=`at`, or a vertical one at x=`at`. Pieces
        of a letter that lie over each other, as a serif does over its stem, count as one stretch."""
        s = self.segs(g)
        if vertical:
            s = s[:, [1, 0, 3, 2]]
        x0, y0, x1, y1 = s.T
        up, down = (y0 <= at) & (at < y1), (y1 <= at) & (at < y0)
        hit = up | down
        xs = x0[hit] + (at - y0[hit]) * (x1[hit] - x0[hit]) / (y1[hit] - y0[hit])
        order = np.argsort(xs, kind="stable")
        out, depth, start = [], 0, 0.0
        for x, way in zip(xs[order], np.where(up[hit], 1, -1)[order]):
            if depth == 0:
                start = x
            depth += way
            if depth == 0 and x > start:
                if out and start - out[-1][1] < SPECK:
                    start = out.pop()[0]
                out.append((float(start), float(x)))
        return out

    def area(self, g):
        """How much ink a glyph has, in square units."""
        return sum(end - start for y in ROWS for start, end in self.runs(g, y)) * (ROWS[1] - ROWS[0])


def shape(face, text, features=""):
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names", f"--text={text}"]
    if features:
        cmd.append(f"--features={features}")
    out = json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    return [(face.order[g["g"]], g["ax"] * face.k, g.get("dx", 0) * face.k) for g in out]


def face_of(font, label, cls, weight=400):
    """A Face of a font in memory. hb-shape reads files, so the font is written to a temporary one first."""
    path = Path(tempfile.mkdtemp(prefix="compose-fonts-")) / f"{label.replace(' ', '-')}.ttf"
    font.flavor = None
    font.save(path)
    return Face(label, cls, path, weight)


def compose_face(label, weight=400, opsz=None, path=None):
    """One of the files in FILES at one weight, or another build of it at `path`."""
    return face_of(at_weight(path or FILES[label], weight, opsz), f"{label} {weight}", class_of(label), weight)
