"""A letter as a grid of dots, so two drawings can be laid over each other and the dots only one of them has stand out.

Comparing dots says where two shapes differ to the eye. Comparing their points would not: the same curve can be drawn
with other points, and a point can move without moving the curve.
"""
import html

import numpy as np
from scipy.ndimage import binary_opening, label as clumps

DOT = 4        # units between dots
LEAST = 2      # dots: a difference thinner than this, 8 units, is rounding along an edge


def grid(left, bottom, right, top):
    """The dots of an area, as (columns, rows). Dots sit half a unit off whole ones, so none lands on a flat edge."""
    return np.arange(left, right, DOT) + 0.5, np.arange(bottom, top, DOT) + 0.5


def dots(rings, xs, ys):
    """Which dots of the grid are inked. rings are the glyph's contours, which may overlap."""
    winding = np.zeros((len(ys), len(xs)), int)
    for ring in rings:
        (x0, y0), (x1, y1) = ring.T, np.roll(ring, -1, axis=0).T
        for ax, ay, bx, by in zip(x0, y0, x1, y1):
            rows = np.nonzero((min(ay, by) <= ys) & (ys < max(ay, by)))[0]
            if len(rows):
                cross = ax + (ys[rows] - ay) * (bx - ax) / (by - ay)
                winding[rows] += np.where(xs[None] > cross[:, None], 1 if by > ay else -1, 0)
    return winding != 0


def silhouette(rings):
    """The contours without their holes: what is left when every counter is filled in."""
    area = lambda r: np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1])
    way = np.sign(area(max(rings, key=lambda r: abs(area(r)))))
    return [r for r in rings if np.sign(area(r)) == way]


def differing(one, two):
    """Dots only one of two drawings has, with what rounding explains left out."""
    return binary_opening(one ^ two, np.ones((LEAST, LEAST)))


def spots(odd, xs, ys):
    """The places the odd dots gather: [(how many, x, y)], the largest first."""
    found, count = clumps(odd)
    out = []
    for i in range(1, count + 1):
        rows, columns = np.nonzero(found == i)
        out.append((len(rows), float(xs[columns].mean()), float(ys[rows].mean())))
    return sorted(out, reverse=True)


def draw(path, title, one, two, xs, ys, lines=()):
    """Write two drawings as one SVG: grey dots are in both, red ones only in the first, blue ones only in the second.
    lines are heights to rule across, such as the baseline and the x-height."""
    left, right, bottom, top = xs[0] - 40, xs[-1] + 40, ys[0] - 40, ys[-1] + 90
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{left:g} {-top:g} {right - left:g} {top - bottom:g}" width="640">',
           f'<title>{html.escape(title)}</title><rect x="{left:g}" y="{-top:g}" width="100%" height="100%" fill="#fff"/>',
           f'<text x="{left + 20:g}" y="{-top + 36:g}" font-family="system-ui" font-size="22">{html.escape(title)}</text>']
    out += [f'<path d="M{left:g} {-y:g}H{right:g}" stroke="#94a3b8" stroke-dasharray="6 6"/>' for y in lines]
    for which, colour, size in ((one & two, "#d4d4d8", 1.1), (one & ~two, "#dc2626", 1.8), (two & ~one, "#2563eb", 1.8)):
        rows, columns = np.nonzero(which)
        d = "".join(f"M{x:g} {-y:g}h0" for x, y in zip(xs[columns], ys[rows]))
        out.append(f'<path d="{d}" stroke="{colour}" stroke-width="{2 * size}" stroke-linecap="round"/>')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join([*out, "</svg>\n"]))
