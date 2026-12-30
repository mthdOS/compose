"""Mask: laid over each other as dots, do shapes that should match really match?

  mirror    One half of a letter such as H, O or T is not the mirror image of the other. Only its outside counts: the
            thin parts of a round lean with the pen on purpose.
  twin      Two letters built from the same part draw it differently: the arch of n and h, the bowl of b and p.
  accent    The body of an accented letter is not its plain letter.

`bun run check:fonts --svg` draws each of these: grey dots are in both shapes, red and blue in only one.
"""
import unicodedata

import numpy as np

from tools.lib.checks import Fault, Scored
from tools.lib.dots import differing, dots, grid, silhouette, spots
from tools.lib.face import LOWER, UPPER

MIRRORED = {"sans": "AHIMOTUVWXYovwx08", "serif": "HIOTo0", "mono": "HIOTo"}  # a serif's A V W X have a thin side
TWINS = ("nh", "bp", "dq")
BODY = (0.15, 0.75)   # twins are compared over this stretch of the x-height, clear of the serifs and joins at its ends
BESIDE = "ĵďľťĽ"      # a j without its dot, and letters whose caron stands beside them
SPOT = 12             # dots: a smaller patch than this, 14 units square, does not show
SCORED = {"mirror": Scored(5, "low"), "twins": Scored(5, "low")}


def mirror(face, c):
    rings = silhouette(face.contours(face.name(c)))
    left, bottom, right, top = face.bounds(face.name(c))
    xs, ys = grid(left - 10, bottom - 10, right + 10, top + 10)
    flipped = [np.column_stack([left + right - r[:, 0], r[:, 1]])[::-1] for r in rings]
    return dots(rings, xs, ys), dots(flipped, xs, ys), xs, ys


def twin(face, pair):
    """The shared part of two letters, the second moved so their stems stand on each other."""
    one, two = (face.name(c) for c in pair)
    middle = np.array([face.xh / 2])
    side = 1 if pair == "dq" else 0  # d and q have their stem on the right
    shift = float(face.profile(one, middle)[side][0] - face.profile(two, middle)[side][0])
    xs, ys = grid(face.bounds(one)[0] - 10, BODY[0] * face.xh, face.bounds(one)[2] + 10, BODY[1] * face.xh)
    return dots(face.contours(one), xs, ys), dots([r + [shift, 0] for r in face.contours(two)], xs, ys), xs, ys


def accented(face):
    """[(accented letter, plain letter)] for letters with one mark above them, which leaves the body alone."""
    for code in sorted(face.cmap):
        parts = unicodedata.normalize("NFD", chr(code))
        if len(parts) == 2 and parts[0] in LOWER + UPPER and chr(code) not in BESIDE and unicodedata.combining(parts[1]) == 230:
            yield chr(code), parts[0]


def accent(face, letter, plain):
    """The body of an accented letter and its plain letter, up to where the lowest accent could start."""
    left, bottom, right, top = face.bounds(face.name(plain))
    middle = np.array([(bottom + top) / 2])
    shift = float(face.profile(face.name(letter), middle)[0][0] - face.profile(face.name(plain), middle)[0][0])
    xs, ys = grid(left - 10, bottom - 10, right + 10, (face.xh if plain.islower() else face.cap) * 0.9)
    return dots([r - [shift, 0] for r in face.contours(face.name(letter))], xs, ys), \
        dots(face.contours(face.name(plain)), xs, ys), xs, ys


def comparisons(face):
    """Every overlay this check makes: (kind, glyph, the two drawings, the grid)."""
    for c in MIRRORED[face.cls] if not face.slanted else ():
        yield "mirror", c, *mirror(face, c)
    for pair in TWINS:
        yield "twin", pair, *twin(face, pair)
    for letter, plain in accented(face):
        yield "accent", letter, *accent(face, letter, plain)


def faults(face):
    out = []
    for kind, glyph, one, two, xs, ys in comparisons(face):
        for size, x, y in spots(differing(one, two), xs, ys):
            if size >= SPOT:
                out.append(Fault(kind, glyph, f"{size} dots differ around {x:.0f}, {y:.0f}", x, y))
                if kind == "mirror":
                    break  # the other half shows the same difference
    return out


def measure(face):
    """The share of the inked area that differs."""
    share = lambda made: float(np.mean([differing(one, two).sum() / (one | two).sum() for one, two, *_ in made]))
    out = {"twins": share([twin(face, p) for p in TWINS])}
    if not face.slanted:
        out["mirror"] = share([mirror(face, c) for c in "HIOTo"])
    return out
