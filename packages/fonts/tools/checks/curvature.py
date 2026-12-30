"""Curvature: does every curve bend evenly, with no hitch a reader could see?

An outline is a chain of short curves. Three things show where one hands over to the next, or inside one:

  kink      The two meet at a slight angle. More than CORNER is a corner, drawn on purpose.
  hitch     They run on in one direction, but the bend jumps from gentle to tight.
  wave      The curve bends the other way for a moment: a lump, or a flat spot.

Points sit on whole units, so each test allows for the rounding of the points it looks at.
"""
import math

import numpy as np

from tools.lib.checks import Fault, Scored
from tools.lib.face import CHARACTERS, FIGURES, LOWER, UPPER

KINK, CORNER = 4.0, 20.0   # degrees
HITCH = 5.0                # change of bend, as 1 over the radius in x-heights: 5 is a fifth of an x-height appearing
TIGHT = 12.0               # a bend harder than this rounds off a corner or ends a serif, and is meant to stand out
SHORT = 24.0               # units: so is a curve shorter than this
WAVE, SWELL = 7.0, 14.0    # degrees: a curve that turns back by less is flat, and by more is a shape of its own
SCORED = {"kinks": Scored(4, "low"), "bend_jump": Scored(4, "low"), "waves": Scored(2, "low")}


def turn(u, v):
    return math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))


def slack(*lengths):
    """Degrees that moving each far end by three quarters of a unit can turn a joint."""
    return sum(math.degrees(math.atan(0.75 / max(1.0, n))) for n in lengths)


def leaving(piece):
    """(direction, bend) at the start of a piece. Turn the piece round for its end."""
    start, rest = piece[0], piece[1:]
    ahead = next((p for p in rest if np.linalg.norm(p - start) > 0.7), rest[-1])
    way = ahead - start
    if len(piece) < 3 or ahead is rest[-1]:
        return way, 0.0
    n = len(piece) - 1
    after = piece[2] - piece[1]
    cross = way[0] * after[1] - way[1] * after[0]
    return way, (n - 1) / n * cross / max(float(np.linalg.norm(way)), 1.0) ** 3


def joints(face, g):
    """Every place two pieces meet, a curve on at least one side: (x, y, degrees, rounding, change of bend or None)."""
    for pieces in face.curves(g):
        for a, b in zip(pieces, pieces[1:] + pieces[:1]):
            if len(a) < 3 and len(b) < 3:
                continue
            (back, bend_in), (way, bend_out) = leaving(a[::-1]), leaving(b)
            come = -back
            jump = None
            if len(a) > 2 and len(b) > 2 and min(np.linalg.norm(p[-1] - p[0]) for p in (a, b)) > SHORT \
                    and max(abs(bend_in), abs(bend_out)) * face.xh < TIGHT:
                jump = abs(-bend_in - bend_out) * face.xh
            yield (*a[-1], turn(come, way), slack(np.linalg.norm(come), np.linalg.norm(way)), jump)


def waves(face, g):
    """Runs of an outline that turn against the runs on both sides of them, by a little: (x, y, degrees)."""
    for pieces in face.curves(g):
        runs = []  # [degrees, x, y, length, ends at a corner]
        for a, b in zip(pieces, pieces[1:] + pieces[:1]):
            size = float(np.linalg.norm(a[-1] - a[0]))
            steps = []
            if len(a) > 2:
                inside = [q - p for p, q in zip(a, a[1:]) if np.linalg.norm(q - p) > 0.7]
                bend = sum(turn(u, v) for u, v in zip(inside, inside[1:]))
                steps.append((bend, *a[len(a) // 2], size, False))
            come, way = -leaving(a[::-1])[0], leaving(b)[0]
            joint = turn(come, way)
            if abs(joint) >= CORNER:
                steps.append((0.0, *a[-1], 0.0, True))
            elif abs(joint) > slack(np.linalg.norm(come), np.linalg.norm(way)):
                steps.append((joint, *a[-1], 0.0, False))
            for bend, x, y, long, corner in steps:
                if not corner and abs(bend) < 0.3:
                    continue
                if runs and not corner and not runs[-1][4] and runs[-1][0] * bend > 0:
                    runs[-1][0] += bend
                    runs[-1][3] += long
                else:
                    runs.append([bend, x, y, long, corner])
        for i, (bend, x, y, long, corner) in enumerate(runs if len(runs) > 2 else []):
            before, after = runs[i - 1], runs[(i + 1) % len(runs)]
            if not (corner or before[4] or after[4]) and long > SHORT and WAVE < abs(bend) < SWELL \
                    and min(abs(before[0]), abs(after[0])) > SWELL:
                yield x, y, bend


def faults(face):
    out = []
    for c in CHARACTERS:
        g = face.name(c)
        for x, y, degrees, give, jump in joints(face, g):
            if KINK + give < abs(degrees) < CORNER:
                out.append(Fault("kink", c, f"{abs(degrees):.0f}°", x, y))
            elif jump is not None and abs(degrees) <= KINK + give and jump > HITCH:
                out.append(Fault("hitch", c, f"bend changes by {jump:.1f}", x, y))
        out += [Fault("wave", c, f"turns back {abs(bend):.0f}°", x, y) for x, y, bend in waves(face, g)]
    return out


def measure(face):
    letters = LOWER + UPPER + FIGURES
    found = [j for c in letters for j in joints(face, face.name(c))]
    smooth = [jump for *_, degrees, give, jump in found if jump is not None and abs(degrees) <= KINK + give]
    return {"kinks": sum(KINK + give < abs(d) < CORNER for *_, d, give, _ in found) / len(letters),
            "bend_jump": float(np.percentile(smooth, 75)) if smooth else float("nan"),
            "waves": sum(1 for c in letters for _ in waves(face, face.name(c))) / len(letters)}
