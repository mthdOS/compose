"""Proportions: how the letters are built, next to other fonts of the type.

Nothing here is right or wrong, so there are no faults to find. It says where a font departs from what readers of its
type are used to: how tall the small letters stand, how wide they run, how heavy they are, how much thick differs from
thin, and how far the thin parts of the o lean from straight up.
"""
import numpy as np

from tools.checks.consistency import bars, stems
from tools.lib.checks import Scored
from tools.lib.face import LOWER

SCORED = {
    "x_height": Scored(2, "near"), "x_to_cap": Scored(1, "near", tuned=True), "width": Scored(2, "near", tuned=True),
    "stem": Scored(2, "near"), "contrast": Scored(2, "near", tuned=True), "ascender": Scored(1, "near"),
    "descender": Scored(1, "near"), "stress": Scored(1, "near", tuned=True),
}


def stress(face):
    """Degrees that the thinnest part of the o leans from straight up, from rays out of its middle. 0 when it has none."""
    rings = sorted(face.contours(face.name("o")), key=lambda c: np.ptp(c[:, 0]))
    inner, outer = rings[0], rings[-1]
    middle = (outer.min(0) + outer.max(0)) / 2

    def reach(ring, angle):
        way = np.array([np.cos(angle), np.sin(angle)])
        a, edge = ring - middle, np.roll(ring, -1, axis=0) - ring
        with np.errstate(divide="ignore", invalid="ignore"):
            across = way[0] * edge[:, 1] - way[1] * edge[:, 0]
            far = (a[:, 0] * edge[:, 1] - a[:, 1] * edge[:, 0]) / across
            along = (a[:, 0] * way[1] - a[:, 1] * way[0]) / across
        hit = far[(far > 0) & (along >= 0) & (along <= 1)]
        return hit.min() if len(hit) else np.nan

    thick = np.array([reach(outer, a) - reach(inner, a) for a in np.radians(np.arange(0, 360, 2))])
    thick = (thick[:90] + thick[90:]) / 2  # both sides of the o are one stroke
    if np.nanmin(thick) / np.nanmax(thick) > 0.95:
        return 0.0
    return float(abs(int(np.nanargmin(thick)) * 2 - 90))


def measure(face):
    stem = float(np.median(list(stems(face)["small"].values())))
    return {
        "x_height": face.xh / 1000, "x_to_cap": face.xh / face.cap,
        "width": float(np.mean([face.adv(face.name(c)) for c in LOWER]) / face.xh), "stem": stem / face.xh,
        "contrast": float(np.median(list(bars(face).values()))) / stem,
        "ascender": face.ymax("l") / face.xh, "descender": -face.ymin("p") / face.xh, "stress": stress(face),
    }
