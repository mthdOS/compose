"""Features: does the font have the characters and OpenType features text needs, and do they work?

  clash     f runs into the letter after it, and no ligature or kerning prevents it.
  missing   A character of Western or Central European text, or a common sign, is not in the font.
  feature   A feature the font's type needs is not there.
"""
import numpy as np

from tools.lib.checks import Fault, Scored
from tools.lib.face import FIGURES, shape

AFTER_F = ["ff", "fi", "fl", "fj", "ffi", "ffl", "fb", "fh", "fk", "ft", "f?", "f!", "f)", "f'", 'f"', "f,", "f.", "f:", "ij"]
CHARACTERS = [*range(0x20, 0x7F), *range(0xA0, 0x149), *range(0x14A, 0x17F),  # without ŉ, withdrawn, and ſ, out of use
              0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026,
              0x2044, 0x20AC, 0x2122, 0x2192, 0x2212]
WANTED = {  # feature: how much it matters, for text
    "kern": 3, "tnum": 2, "case": 1, "ccmp": 1, "frac": 1, "liga": 1, "lnum": 1, "mark": 1, "onum": 1, "pnum": 1,
    "zero": 1, "calt": 0.5, "locl": 0.5, "ss01": 0.5, "sups": 0.5,
}
CELL = {"kern", "tnum", "pnum", "liga"}  # what a font with one width for every character has no use for
NEEDED = {"sans": ("kern", "tnum", "ccmp", "mark"), "serif": ("kern", "tnum", "ccmp", "mark"), "mono": ("zero",)}
OVERLAP = 4.0  # units: closer than this is a touch, further is a clash
SCORED = {"wanted": Scored(4, "share"), "clear_f": Scored(4, "share"), "characters": Scored(2, "share")}


def tags(face):
    return {r.FeatureTag for table in ("GSUB", "GPOS") if table in face.font and face.font[table].table.FeatureList
            for r in face.font[table].table.FeatureList.FeatureRecord}


def clashes(face):
    for text in AFTER_F:
        if any(face.name(c) is None for c in text):
            continue
        glyphs = shape(face, text)
        for (a, adv, _), (b, _, shift) in zip(glyphs, glyphs[1:]):
            apart = face.profile(b)[0] + adv + shift - face.profile(a)[1]
            if np.nansum(apart < -OVERLAP) >= 2:
                yield text
                break


def absent(face):
    # a no-break space, a soft hyphen and the like need no drawing, but they do need a character
    return [chr(c) for c in CHARACTERS if c not in face.cmap]


def faults(face):
    have = tags(face)
    wide = {adv for _, adv, _ in shape(face, FIGURES)}
    return [Fault("clash", text, "overlap") for text in clashes(face)] \
        + [Fault("missing", c, f"U+{ord(c):04X}") for c in absent(face)] \
        + [Fault("feature", tag, "not in the font") for tag in NEEDED[face.cls]
           if tag not in have and not (tag == "tnum" and len(wide) == 1)]


def measure(face):
    want = {t: w for t, w in WANTED.items() if face.cls != "mono" or t not in CELL}
    have = tags(face)
    return {"wanted": sum(w for t, w in want.items() if t in have) / sum(want.values()),
            "clear_f": 1 - sum(1 for _ in clashes(face)) / len(AFTER_F),
            "characters": 1 - len(absent(face)) / len(CHARACTERS)}
