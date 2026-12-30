"""Kerning: does every pair of letters sit as far apart as the pairs around it?

  touch     Two outlines come closer than TOUCH, across a row or on a slant.
  gap       A pair is GAP wider or tighter than well-made fonts of the same type set it (sources/kern-targets.json),
            once the font's own overall looseness is taken out.
  merge     r and n stand closer than the two stems of m do, so `rn` reads as `m`.
  accent    An accented letter is kerned differently from its plain letter, and nothing it would hit explains it.

Monospaced fonts do not kern: they are checked for `touch` and `merge` only.
"""
import math
import unicodedata

import numpy as np

from tools.lib.checks import Fault, Scored
from tools.lib.face import LOWER, UPPER, shape
from tools.lib.pairs import (EXTRA, KERN, TOUCHING, closest, kern_base, kern_level, kern_ratio, kern_targets,
                             pair_ratios, shaped_advances)

TOUCH = 0.025     # x-heights: kerning keeps 0.03 or more, and rounding takes a little of it
GAP = 0.20        # share of the target, either way ...
GAP_ENDS = 0.30   # ... and at the lightest and heaviest weights, which are kerned with Regular in mind
JOINED = 0.85     # r and n stand at least this share of m's own counter apart
SAME = 3          # units: kerning that differs by less than this is the same
SCORED = {
    "kern_miss": Scored(5, "low", tuned=True),
    "kern_touching": Scored(3, "low"),
    "kern_used": Scored(2, "share"),
}


def off_target(face):
    """{pair: how much wider (above 0) or tighter it is than its target, as a share}, every pair with a target."""
    targets = kern_targets()[face.cls]
    ratios = pair_ratios(face, {p for p in targets if all(face.name(c) for c in p)})
    level = kern_level(ratios, targets)
    return {p: r / (targets[p] * math.exp(level[p[0].islower() and p[1].islower()])) - 1 for p, r in ratios.items()}


def touching(face, chars):
    adv = shaped_advances(face, chars)
    for (a, b), units in adv.items():
        ga, gb = face.name(a), face.name(b)
        apart = closest(face, ga, gb, units, reach=TOUCH)
        if apart >= TOUCH or a.isdigit() and b.isdigit():
            continue
        # a quote over a comma is no nearer for being kerned: moving the two apart has to open the gap
        if (closest(face, ga, gb, units + 20, reach=TOUCH + 0.05) - apart) * face.xh >= 2:
            yield a + b, apart * face.xh


def merging(face):
    row = np.array([face.xh / 2])
    (r, adv, _), (n, _, _) = shape(face, "rn", "-liga,-clig,-calt")
    apart = float(face.profile(n, row)[0][0] + adv - face.profile(r, row)[1][0])
    runs = face.runs(face.name("m"), face.xh / 2)
    return apart, runs[1][0] - runs[0][1]


def accents(face):
    """Accented letters that kern differently from their plain letter beside the letters most often kerned."""
    accented = {}
    for code in face.cmap:
        parts = unicodedata.normalize("NFD", chr(code))
        if len(parts) == 2 and parts[0] in LOWER + UPPER and unicodedata.combining(parts[1]):
            accented[chr(code)] = parts[0]
    after = "aeonvwy.,"
    adv = shaped_advances(face, sorted(set(accented) | set(accented.values()) | set(after)))
    for letter, plain in accented.items():
        for other in after:
            differ = (adv[(letter, other)] - face.adv(face.name(letter))) - (adv[(plain, other)] - face.adv(face.name(plain)))
            near = closest(face, face.name(letter), face.name(other), adv[(letter, other)] - differ)
            if abs(differ) > SAME and near * face.xh > 0.06 * face.xh:
                yield letter + other, f"{differ:+.0f} units from {plain}{other}"


def faults(face):
    chars = [c for c in TOUCHING + EXTRA if face.name(c)]
    out = [Fault("touch", pair, f"{units:.0f} units apart") for pair, units in touching(face, chars)]
    apart, counter = merging(face)
    if apart < JOINED * counter:
        out.append(Fault("merge", "rn", f"{apart:.0f} units apart, and m's counter is {counter:.0f}"))
    if face.cls == "mono":
        return out
    limit = GAP if face.weight == 400 else GAP_ENDS
    out += [Fault("gap", pair, f"{miss:+.0%} against fonts of its type") for pair, miss in off_target(face).items()
            if abs(miss) > limit]
    return out + [Fault("accent", pair, note) for pair, note in accents(face)]


def measure(face):
    if face.cls == "mono":
        apart, counter = merging(face)
        return {"kern_touching": sum(1 for _ in touching(face, list(LOWER + UPPER))), "rn_apart": apart / counter}
    miss = off_target(face)
    moved = [abs(kern_ratio(face, p)[0] - kern_ratio(face, p, "-kern")[0]) * kern_base(face, p.islower()) * face.xh > 4
             for p in KERN]
    return {"kern_miss": float(np.mean([abs(m) for m in miss.values()])),
            "kern_touching": sum(1 for _ in touching(face, list(LOWER + UPPER))),
            "kern_used": sum(moved) / len(moved)}
