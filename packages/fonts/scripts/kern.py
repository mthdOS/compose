#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "numpy"]
# ///
"""Kern Compose Serif so every pair of letters sits as far apart as the same pair does in Compose Sans.

The base font's kerning was drawn for the Sans, and its letter spacing is the reference here. Serif has other shapes
at the letter edges (serifs, thinner horizontals), so the same pairs end up looser or tighter than they should.
This pass measures the optical gap of every pair of letters in both families (the mean distance between the two
outlines over the rows both letters occupy, each distance capped at half an x-height) and adds one correcting kern
lookup to the Serif for the pairs where the two differ. The Serif's own kerning stays; the correction goes on top.
Sans is not changed.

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
MOST_TIGHT = -120  # largest tightening, in units at 1000 per em
MOST_LOOSE = 40    # largest loosening
LEAVE = 0.06       # a correction never leaves less than this (in x-heights) between the outlines
MARK = "Kerning balanced."
FAMILIES = ("ComposeSerif",)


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


def corrections(audit, face, reference):
    xh = face.xh
    pairs = [(a, b) for a in LOWER for b in LOWER] + [(a, b) for a in UPPER for b in UPPER + LOWER]
    pairs += [(a, p) for a, ps in AFTER_LETTER.items() for p in ps]
    out = {}
    for a, b in pairs:
        got, want = measure(audit, face, a, b), measure(audit, reference, a, b)
        if got is None or want is None:
            continue
        (value, _), ga, gb, adv, hi = got
        units = (want[0][0] - value) * xh
        units = min(MOST_LOOSE, max(MOST_TIGHT, units))
        while units < 0:  # never leave the pair touching
            after, hit = audit.gap(face, ga, gb, adv + units, 0, hi)
            if not hit and after >= LEAVE:
                break
            units += 5
        if abs(units) >= LEAST:
            out[(face.name(a), face.name(b))] = round(units)
    return out


def static_face(audit, path, label, cls):
    font = TTFont(path)
    location = {a.axisTag: (400 if a.axisTag == "wght" else a.defaultValue) for a in font["fvar"].axes}
    static = Path(tempfile.mkdtemp()) / f"{label}-400.ttf"
    instantiateVariableFont(font, location, inplace=False).save(static)
    face = audit.Face(label + " 400", cls, static)
    face.xh, face.cap = face.ymax("x"), face.ymax("H")
    return face


def apply(path, audit):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already balanced: rebuild it first (bun run build)")
    sans = ROOT / "fonts" / "ComposeSans" / "variable" / path.name.replace("ComposeSerif", "ComposeSans")
    face = static_face(audit, path, "serif", "serif")
    fixes = corrections(audit, face, static_face(audit, sans, "sans", "sans"))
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
