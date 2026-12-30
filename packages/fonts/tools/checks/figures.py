"""Figures: do the numbers line up in a table and match the text around them?

  width     Tabular figures (`tnum`) differ in width, so a column of them does not line up.
  height    A lining figure stands taller or shorter than the others.
  colour    Figures are darker or lighter than the capitals beside them.
"""
import math

import numpy as np

from tools.checks.features import tags
from tools.lib.checks import Fault, Scored
from tools.lib.face import FIGURES, UPPER, shape

HEIGHT_OFF = 0.04  # x-heights: rounds such as 0 and 8 pass the flat 7 by about 0.03
COLOUR_OFF = 0.15  # share: how much more or less ink figures carry for their room
SCORED = {
    "figure_columns": Scored(2, "share"), "figure_choice": Scored(3, "share"), "figure_tops": Scored(2, "low"),
    "figure_colour": Scored(2, "low"),
}


def widths(face, features=""):
    return [adv for _, adv, _ in shape(face, FIGURES, features)]


def tops(face):
    """Heights of the lining figures, whichever kind the font sets by default."""
    return [face.bounds(glyph)[3] for glyph, _, _ in shape(face, FIGURES, "lnum")]


def colour(face):
    """Ink of the figures for the room they take, as a share of the capitals'."""
    ink = lambda text: np.mean([face.area(face.name(c)) / face.adv(face.name(c)) for c in text])
    return float(ink(FIGURES) / ink(UPPER))


def faults(face):
    out = []
    wide = widths(face, "tnum")
    if np.ptp(wide) > 0.5:
        out.append(Fault("width", FIGURES, f"from {min(wide):.0f} to {max(wide):.0f} units wide"))
    high = tops(face)
    usual = float(np.median(high))
    out += [Fault("height", c, f"{top - usual:+.0f} units off the others", 0, top) for c, top in zip(FIGURES, high)
            if abs(top - usual) > HEIGHT_OFF * face.xh]
    if abs(math.log(colour(face))) > COLOUR_OFF:
        out.append(Fault("colour", FIGURES, f"{colour(face) - 1:+.0%} ink against the capitals"))
    return out


def measure(face):
    have = tags(face)
    default, tabular = np.ptp(widths(face)), np.ptp(widths(face, "tnum"))
    lining = "lnum" in have or np.ptp([face.ymax(c) for c in FIGURES]) < 0.2 * face.cap
    choice = [default > 1 or "pnum" in have, "onum" in have, lining] if face.cls != "mono" else [lining]
    return {"figure_columns": float(tabular < 1), "figure_choice": sum(choice) / len(choice),
            "figure_tops": float(np.std(tops(face)) / face.xh), "figure_colour": abs(math.log(colour(face)))}
