#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1", "numpy"]
# ///
"""Kern Compose Sans and Serif toward the spacing that well-spaced fonts give each pair.

This pass measures the optical gap of every pair of letters (the mean distance between the two outlines over the
rows both letters occupy, each distance capped at half an x-height) as a ratio of the font's own base gap (the mean
of n-n and o-o, or of H-H and O-O when a capital is involved), and adds one correcting kern lookup that brings each
pair to the ratio the reference fonts give it: the median of the serif references for Serif, of the sans references
for Sans (sources/kern-targets.json, from kern-targets.py), scaled by how loose or tight the font sets its pairs
overall (audit.kern_level), since that is the font's own spacing and not kerning's to change. Open shapes such as c,
e and y, and a period after v, w or y, measure wider than that in every good font; aiming them all at it would crowd
them.

Pairs are measured at Regular and the values apply to every weight. Capitals followed by lowercase are measured over
the x-height only, so a capital's overhang is not mistaken for space. Corrections are limited, never bring two
outlines closer than a clearance at Thin, Regular or the heavy weight, and are skipped inside a dead zone so that
pairs that already agree are left alone. Only pairs where one side leans, overhangs or opens away from the other
(OPEN_RIGHT, OPEN_LEFT), or where a mark is involved, are corrected; the rest keep the spacing their sidebearings
give them, and are only pushed apart if they would come too close. Ligatures take the kerning of their end letters.
The font's own kerning stays; the correction goes on top.

Run after bearings.py (bun run build does all of them). Rewrites fonts/ComposeSans and fonts/ComposeSerif in place;
running it again replaces its own lookup, so kerning can be redone without rebuilding.
"""
import importlib.util
import json
import math
import os
import subprocess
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
# Sides that sidebearings cannot space, because they lean, overhang or open away from the next letter. Following the
# sidebearing method (round and straight sides are spaced by their bearings, and kerning is for the exceptions), a
# pair is corrected only when one of these faces the other letter, or a mark is involved. Round and straight sides
# such as e, c, o and a are left alone even where the gap measure reads an open aperture as space between letters.
OPEN_RIGHT = set("frtkvwxyAFKLPRTVWXY")
OPEN_LEFT = set("jvwxyAJTVWXY")
DEAD = 0.03        # a pair within this (as |log| of its gap over the target) of its target is left alone
MARK = "Kerning balanced."
FAMILIES = ("ComposeSans", "ComposeSerif")


def load_audit():
    spec = importlib.util.spec_from_file_location("audit", ROOT / "scripts" / "audit.py")
    audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(audit)
    return audit


def pair_list():
    pairs = [a + b for a in LOWER for b in LOWER] + [a + b for a in UPPER for b in UPPER + LOWER]
    return pairs + [a + p for a, ps in AFTER_LETTER.items() for p in ps]


def measure(audit, face, a, b):
    """(optical gap in x-heights, touching), glyphs, advance of a, rows used, for the pair as the font sets it now."""
    shaped = audit.shape(face, a + b)
    if len(shaped) != 2:
        return None
    (ga, adv, _), (gb, _, _) = shaped
    tall = a.isupper() and (b.isupper() or b in audit.PUNCT)
    hi = face.cap if tall else face.xh
    return audit.gap(face, ga, gb, adv, 0, hi), ga, gb, adv, hi


FULL = np.arange(-350, 1050, 5.0)  # every row a letter, figure or mark can reach, at 1000 units per em
TOUCHING = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;:!?'\"()-/&"


def closest(face, ga, gb, adv, hi=None):
    """Smallest horizontal distance between the two outlines at any row of the full height, in x-heights (large if
    they never share a row). The gap is read over body rows only, but a capital's top serif and an ascender's flag
    meet above the x-height, so clearance is checked everywhere."""
    rows = FULL
    _, right = face.profile(ga, rows)
    left, _ = face.profile(gb, rows)
    d = left + adv - right
    d = d[~np.isnan(d)]
    return float(d.min() / face.xh) if len(d) else 9.0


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


def corrections(audit, face, targets, heavy=None, thin=None):
    base = {"lc": audit.kern_base(face, True), "uc": audit.kern_base(face, False)}
    level = audit.kern_level(audit.pair_ratios(face, set(pair_list()) & set(targets)), targets)
    out = {}
    for a, b in pair_list():
        got = measure(audit, face, a, b)
        if got is None or a + b not in targets:
            continue
        (value, _), ga, gb, adv, hi = got
        kind = "lc" if a.islower() and b.islower() else "uc"
        target = targets[a + b] * base[kind] * np.exp(level[kind == "lc"])
        # pairs with no open side are spaced by their bearings alone, and pairs near their target are left as they
        # are; both are still pushed apart below if they come too close
        exception = a in OPEN_RIGHT or b in OPEN_LEFT or a in audit.PUNCT or b in audit.PUNCT
        keep = not exception or abs(np.log(max(value, 1e-3) / target)) < DEAD
        units = 0 if keep else solve(audit, face, ga, gb, adv, hi, target)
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


def shaped_advances(face, chars):
    """Advance of each first letter next to each second one, kerning included: {(a, b): units}, from one shaping run
    over a walk through every ordered pair."""
    todo, walk, stack = {c: list(chars) for c in chars}, [], [chars[0]]
    while stack:
        if todo[stack[-1]]:
            stack.append(todo[stack[-1]].pop())
        else:
            walk.append(stack.pop())
    text = "".join(reversed(walk))
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names",
           "--features=-liga,-clig,-dlig,-calt", f"--text={text}"]
    out = json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    return {(text[i], text[i + 1]): out[i]["ax"] * face.k for i in range(len(text) - 1)}


def repairs(audit, faces, done):
    """Pairs among TOUCHING that no correction covers and that come too close at some weight: pushed apart just enough.
    faces is [(face, clearance in x-heights)]; done holds the pairs already corrected."""
    chars = [c for c in TOUCHING if all(f.name(c) for f, _ in faces)]
    need = {}
    for face, clear in faces:
        adv = shaped_advances(face, chars)
        prof = {c: face.profile(face.name(c), FULL) for c in chars}
        for a in chars:
            right = np.where(np.isnan(prof[a][1]), -np.inf, prof[a][1])
            for b in chars:
                if (face.name(a), face.name(b)) in done or a.isdigit() and b.isdigit():
                    continue  # figures keep their widths, so columns of them still line up
                left = np.where(np.isnan(prof[b][0]), np.inf, prof[b][0])
                d = float(np.min(left - right)) + adv[(a, b)]
                short = clear * face.xh - d
                if short > 0:
                    need[(a, b)] = max(need.get((a, b), 0), short)
    out = {}
    for (a, b), short in need.items():
        units = min(MOST_REPAIR, 5 * math.ceil(short / 5))
        out[(faces[0][0].name(a), faces[0][0].name(b))] = units
    return out


WORD = 0.50  # least room, in x-heights, between two letters' outlines across a word space: every reference keeps 0.54
             # or more for the tightest of r-f and y-j, roman or italic


def word_space(face):
    """Kerning against the space where an overhang closes a word space up (an italic f's tail, a j's hook, r's arm).
    Every pair of letters is set either side of a space; where their outlines come closer than WORD, the shortfall
    is shared by how far each letter reaches into the space there, and each letter's largest share becomes its
    kerning against the space: {(left, right): units}."""
    space = face.name(" ")
    chars = [c for c in TOUCHING if c.isalpha() and face.name(c)]
    adv = shaped_advances(face, chars + [" "])  # the font's own kerning against the space counts
    prof = {c: face.profile(face.name(c), FULL) for c in chars}
    need_right, need_left = {}, {}
    for a in chars:
        right = np.where(np.isnan(prof[a][1]), -np.inf, prof[a][1])
        reach_a = right - adv[(a, " ")]  # how far past its advance the letter reaches, row by row
        for b in chars:
            gap = adv[(" ", b)]
            left = np.where(np.isnan(prof[b][0]), np.inf, prof[b][0])
            d = left + gap - reach_a
            i = int(np.argmin(d))
            short = WORD * face.xh - d[i]
            if not np.isfinite(d[i]) or short <= 0:
                continue
            into_a, into_b = max(reach_a[i] + gap / 2, 1), max(gap / 2 - left[i], 1)
            share = into_a / (into_a + into_b)
            need_right[a] = max(need_right.get(a, 0), short * share)
            need_left[b] = max(need_left.get(b, 0), short * (1 - share))
    out = {}
    for c, units in need_right.items():
        out[(face.name(c), space)] = 5 * math.ceil(units / 5)
    for c, units in need_left.items():
        out[(space, face.name(c))] = 5 * math.ceil(units / 5)
    return out


def ligature_pairs(font, fixes):
    """A ligature takes the kerning of the letters at its ends: f_i on the right is i, on the left it is f. Without
    this, "fi" followed by a period would miss the i-period correction."""
    names = set(font.getGlyphOrder())
    out = {}
    for lig in (n for n in names if "_" in n and all(part in names for part in n.split("_"))):
        first, last = lig.split("_")[0], lig.split("_")[-1]
        for (a, b), units in fixes.items():
            if a == last and (lig, b) not in fixes:
                out[(lig, b)] = units
            if b == first and (a, lig) not in fixes:
                out[(a, lig)] = units
    return out


def static_face(audit, path, label, cls, weight=400):
    font = TTFont(path)
    location = {a.axisTag: (weight if a.axisTag == "wght" else a.defaultValue) for a in font["fvar"].axes}
    static = Path(tempfile.mkdtemp()) / f"{label}-{weight}.ttf"
    instantiateVariableFont(font, location, inplace=False).save(static)
    face = audit.Face(f"{label} {weight}", cls, static)
    face.xh, face.cap = face.ymax("x"), face.ymax("H")
    return face


def undo(font):
    """Remove the correction lookup a previous run added (always the last one, in the kern feature) and its mark."""
    gpos = font["GPOS"].table
    index = gpos.LookupList.LookupCount - 1
    for record in gpos.FeatureList.FeatureRecord:
        if record.FeatureTag == "kern" and index in record.Feature.LookupListIndex:
            record.Feature.LookupListIndex.remove(index)
            record.Feature.LookupCount = len(record.Feature.LookupListIndex)
    if any(index in r.Feature.LookupListIndex for r in gpos.FeatureList.FeatureRecord):
        sys.exit("the last lookup is not this pass's own: rebuild the fonts first (bun run build)")
    del gpos.LookupList.Lookup[index]
    gpos.LookupList.LookupCount = index
    for rec in [r for r in font["name"].names if r.nameID == 10]:
        rec.string = rec.toUnicode().replace(f" {MARK}", "")


def apply(path, audit):
    font = TTFont(path)
    name = font["name"]
    source = path
    if MARK in (name.getDebugName(10) or ""):
        undo(font)  # a font kerned before: take this pass's lookup out again, so it can be redone on its own
        source = Path(tempfile.mkdtemp()) / path.name
        font.save(source)
        font = TTFont(source)
        name = font["name"]
    cls = "serif" if "Serif" in path.name else "sans"
    targets = audit.kern_targets()
    if not targets:
        sys.exit(f"{audit.TARGETS.relative_to(ROOT)} is missing: run scripts/kern-targets.py")
    face = static_face(audit, source, cls, cls)
    heavy = static_face(audit, source, "heavy", cls, HEAVY)
    thin = static_face(audit, source, "thin", cls, THIN)
    fixes = corrections(audit, face, targets[cls], heavy, thin)
    pushed = repairs(audit, [(face, CLEAR), (heavy, CLEAR_HEAVY), (thin, CLEAR_THIN)], fixes)
    fixes.update(pushed)
    spaced = word_space(face)
    fixes.update(spaced)
    fixes.update(ligature_pairs(font, fixes))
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
    print(f"{path.relative_to(ROOT)}: {len(fixes)} pairs corrected ({tight} tightened, {len(fixes) - tight} loosened,"
          f" {len(pushed)} of them only pushed apart, {len(spaced)} against the word space)")


if __name__ == "__main__":
    audit = load_audit()
    for family in FAMILIES:
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            apply(path, audit)
