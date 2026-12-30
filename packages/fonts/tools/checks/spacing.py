"""Spacing: do the letters stand at an even beat before any kerning?

  uneven    Letters that begin (or end) with the same kind of stroke, such as h m n or c d e o, leave different room
            beside it.
  cell      A character of a monospaced font is not as wide as the others.
"""
import numpy as np

from tools.lib.checks import Fault, Scored
from tools.lib.face import LOWER
from tools.lib.pairs import pair_gap

SIDES = {  # letters that share a side: (side, what it is, letters)
    "lowercase stems, left": ("left", "bhkmnpr"), "lowercase rounds, left": ("left", "cdeoq"),
    "lowercase stems, right": ("right", "hmn"), "lowercase rounds, right": ("right", "bop"),
    "capital stems, left": ("left", "BDEFHIKLNPR"), "capital rounds, left": ("left", "CGOQ"),
    "capital stems, right": ("right", "HIN"), "capital rounds, right": ("right", "DOQ"),
}
UNEVEN = 0.03  # x-heights: about 14 units, a sixth of a stem at Regular
SCORED = {
    "rhythm": Scored(5, "low"),
    "side_spread": Scored(2, "low"),
    "texture": Scored(2, "low"),
    "word_space": Scored(1, "near"),
}


def rooms(face):
    """{group: {letter: room beside it, in units}}. Room is read off the stroke between a quarter and three quarters of
    the way up, so a serif at the top or foot does not count as the stroke."""
    out = {}
    for name, (side, letters) in SIDES.items():
        top = face.xh if letters[0].islower() else face.cap
        rows = np.arange(0.25 * top, 0.75 * top, 5.0)
        group = {}
        for c in letters:
            left, right = face.profile(face.name(c), rows)
            group[c] = float(np.nanmin(left) if side == "left" else face.adv(face.name(c)) - np.nanmax(right))
        out[name] = group
    return out


def faults(face):
    out = []
    if face.cls == "mono":  # letters are fitted to the cell, so equal strokes cannot keep equal room
        widths = {c: face.adv(g) for c, g in face.cmap.items()}
        cell = face.adv(face.name("n"))
        out = [Fault("cell", chr(c), f"{w:.0f} units wide, not {cell:.0f}") for c, w in widths.items() if w not in (0, cell)]
    else:
        for name, group in rooms(face).items():
            usual = float(np.median(list(group.values())))
            out += [Fault("uneven", c, f"{room - usual:+.0f} units of room ({name})") for c, room in group.items()
                    if abs(room - usual) > UNEVEN * face.xh]
    return out


def measure(face):
    small = [a + b for a in "nhmulib" for b in "nhmulibo"] + ["o" + b for b in "nhmulibo"]
    capital = [a + b for a in "HIEL" for b in "HIEL"] + ["HO", "OH", "OO", "IO", "OI"]
    beat = []
    for pairs in (small, capital):
        gaps = [pair_gap(face, p)[0] for p in pairs]
        beat.append(float(np.std(gaps) / np.mean(gaps)))
    ink = [face.area(face.name(c)) / face.adv(face.name(c)) for c in LOWER]
    out = {"rhythm": float(np.mean(beat)), "texture": float(np.std(ink) / np.mean(ink)),
           "word_space": face.adv(face.name(" ")) / face.xh}
    if face.cls != "mono":
        out["side_spread"] = float(np.mean([np.ptp(list(g.values())) for g in rooms(face).values()]) / face.xh)
    return out
