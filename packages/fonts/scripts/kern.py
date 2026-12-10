#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "numpy"]
# ///
"""Kern Compose Serif like Compose Sans, and tighten the pairs both leave loose.

The base font's kerning was drawn for the Sans, and its letter spacing is the reference here. Serif has other shapes
at the letter edges (serifs, thinner horizontals), so the same pairs end up looser or tighter than they should.
This pass measures the optical gap of every pair of letters (the mean distance between the two outlines over the
rows both letters occupy, each distance capped at half an x-height) and adds one correcting kern lookup. Two
corrections, in this order:
  1. Serif pairs are brought to the gap the same pair has in Sans.
  2. In both families, a pair whose gap is more than a tenth wider than the font's own n-n (lowercase) or H-H
     (capitals) gap is tightened to a sixteenth wider, so open pairs like AV, LT and wa do not leave holes in a line.
The font's own kerning stays; the correction goes on top.

Pairs are measured at Regular and the values apply to every weight. Capitals followed by lowercase are measured over
the x-height only, so a capital's overhang is not mistaken for space. Corrections are limited, never leave a pair
touching, and are skipped inside a dead zone so that pairs that already agree are left alone.

Run after bearings.py (bun run build does all of them). Rewrites fonts/ComposeSerif in place.
"""
import importlib.util
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
from fontTools.otlLib import builder as otl
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
LOWER = "abcdefghijklmnopqrstuvwxyz"
UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
AFTER_LETTER = {"A": ".,", "F": ".,", "L": ".,", "P": ".,", "T": ".,", "V": ".,", "W": ".,", "Y": ".,", "r": ".,",
                "v": ".,", "w": ".,", "y": ".,", "f": "?!"}
LEAST = 6          # corrections smaller than this many units are dropped
MOST_TIGHT = -200  # largest tightening, in units at 1000 per em
MOST_LOOSE = 40    # largest loosening
LEAVE = 0.06       # a correction never leaves less than this (in x-heights) between the outlines
CLEAR = 0.09       # nor brings the outlines' closest approach within this many x-heights at Regular ...
CLEAR_HEAVY = 0.06  # ... or within this many at the heavy weight, where the same kern closes in further
HEAVY = 800
THIN = 100
CLEAR_THIN = 0.07  # and within this many at the thin weight, where open terminals face the next letter
MOST_REPAIR = 150  # a pair whose closest approach is too small is pushed apart by at most this much
STEMS = {"lc": "nhmulibo", "uc": "HIELO"}  # letters whose mutual spacing is the rhythm of a line
LOOSE = 1.03       # a pair wider than this many times the font's own n-n or H-H gap counts as loose
TARGET = 1.01      # and is tightened to this many times
MARK = "Kerning balanced."
FAMILIES = ("ComposeSans", "ComposeSerif")


def load_audit():
    spec = importlib.util.spec_from_file_location("audit", ROOT / "scripts" / "audit.py")
    audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(audit)
    return audit


def measure(audit, face, a, b):
    """(optical gap in x-heights, advance of a, rows used) for the pair as the font sets it now, or None."""
    shaped = audit.shape(face, a + b)
    if len(shaped) != 2:
        return None
    (ga, adv, _), (gb, _, _) = shaped
    tall = a.isupper() and b.isupper() or b in ".,?!" and a.isupper()
    hi = face.cap if tall else face.xh
    return audit.gap(face, ga, gb, adv, 0, hi), ga, gb, adv, hi


def closest(face, ga, gb, adv, hi):
    """Smallest horizontal distance between the two outlines at any row, in x-heights (large if they never share a row)."""
    rows = np.arange(0, hi, 5.0)
    _, right = face.profile(ga, rows)
    left, _ = face.profile(gb, rows)
    d = left + adv - right
    d = d[~np.isnan(d)]
    return float(d.min() / face.xh) if len(d) else 9.0


def tighten(value, base):
    return min(value, TARGET * base) if value > LOOSE * base else value


def solve(audit, face, ga, gb, adv, hi, target):
    """The change of advance, within the limits, that gives the pair this optical gap. The gap is capped per row, so
    it falls more slowly than the advance does while the letters are far apart: it is found by bisection."""
    gap = lambda units: audit.gap(face, ga, gb, adv + units, 0, hi)[0]
    low, high = MOST_TIGHT, MOST_LOOSE
    if gap(low) >= target:
        return low
    if gap(high) <= target:
        return high
    for _ in range(14):
        mid = (low + high) / 2
        low, high = (mid, high) if gap(mid) < target else (low, mid)
    return (low + high) / 2


def corrections(audit, face, reference=None, heavy=None, thin=None):
    xh = face.xh
    pairs = [(a, b) for a in LOWER for b in LOWER] + [(a, b) for a in UPPER for b in UPPER + LOWER]
    pairs += [(a, p) for a, ps in AFTER_LETTER.items() for p in ps]
    base = {"lc": measure(audit, face, "n", "n")[0][0], "uc": measure(audit, face, "H", "H")[0][0]}
    ref_base = {"lc": measure(audit, reference, "n", "n")[0][0], "uc": measure(audit, reference, "H", "H")[0][0]} \
        if reference else base
    out = {}
    for a, b in pairs:
        got = measure(audit, face, a, b)
        want = measure(audit, reference, a, b) if reference else got
        if got is None or want is None:
            continue
        (value, _), ga, gb, adv, hi = got
        kind = "lc" if a.islower() and b.islower() else "uc"
        # the reference's gap (this font's own, without one), then tightened if it is loose
        target = want[0][0] * base[kind] / ref_base[kind]
        if not (a in STEMS[kind] and b in STEMS[kind]):  # straight-sided pairs are spaced by their bearings alone
            target = tighten(target, base[kind])
        units = solve(audit, face, ga, gb, adv, hi, target)
        fat = audit.shape(heavy, a + b) if heavy else None
        if fat and len(fat) != 2:
            fat = None
        slim = audit.shape(thin, a + b) if thin else None
        if slim and len(slim) != 2:
            slim = None

        def fits(units):
            after, hit = audit.gap(face, ga, gb, adv + units, 0, hi)
            if hit or after < LEAVE and units < 0 or closest(face, ga, gb, adv + units, hi) < CLEAR:
                return False
            if slim and closest(thin, slim[0][0], slim[1][0], slim[0][1] + units, hi) < CLEAR_THIN:
                return False
            return not fat or closest(heavy, fat[0][0], fat[1][0], fat[0][1] + units, hi) >= CLEAR_HEAVY

        while units < MOST_REPAIR and not fits(units):  # never leave the pair touching, at any weight
            units += 5
        if abs(units) >= LEAST:
            out[(face.name(a), face.name(b))] = round(units)
    return out


def static_face(audit, path, label, cls, weight=400):
    font = TTFont(path)
    location = {a.axisTag: (weight if a.axisTag == "wght" else a.defaultValue) for a in font["fvar"].axes}
    static = Path(tempfile.mkdtemp()) / f"{label}-{weight}.ttf"
    instantiateVariableFont(font, location, inplace=False).save(static)
    face = audit.Face(f"{label} {weight}", cls, static)
    face.xh, face.cap = face.ymax("x"), face.ymax("H")
    return face


def apply(path, audit):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already balanced: rebuild it first (bun run build)")
    sans = ROOT / "fonts" / "ComposeSans" / "variable" / path.name.replace("ComposeSerif", "ComposeSans")
    face = static_face(audit, path, "serif" if "Serif" in path.name else "sans", "serif" if "Serif" in path.name else "sans")
    reference = static_face(audit, sans, "sans", "sans") if "Serif" in path.name else None
    heavy = static_face(audit, path, "heavy", "serif" if "Serif" in path.name else "sans", HEAVY)
    thin = static_face(audit, path, "thin", "serif" if "Serif" in path.name else "sans", THIN)
    fixes = corrections(audit, face, reference, heavy, thin)
    order = font.getReverseGlyphMap()
    pairs = {pair: (otl.buildValue({"XAdvance": units}), None) for pair, units in fixes.items()}
    if pairs:
        gpos = font["GPOS"].table
        subtables = otl.buildPairPosGlyphsSubtable(pairs, order)
        lookup = otl.buildLookup([subtables])
        gpos.LookupList.Lookup.append(lookup)
        gpos.LookupList.LookupCount = len(gpos.LookupList.Lookup)
        index = gpos.LookupList.LookupCount - 1
        for record in gpos.FeatureList.FeatureRecord:
            if record.FeatureTag == "kern":
                record.Feature.LookupListIndex.append(index)
                record.Feature.LookupCount = len(record.Feature.LookupListIndex)
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    tight = sum(1 for u in fixes.values() if u < 0)
    print(f"{path.relative_to(ROOT)}: {len(fixes)} pairs corrected ({tight} tightened, {len(fixes) - tight} loosened)")


if __name__ == "__main__":
    audit = load_audit()
    for family in FAMILIES:
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            apply(path, audit)
