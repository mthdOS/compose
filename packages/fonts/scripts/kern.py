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

In the italics every pair is corrected, not only those with an open side: their sidebearings come from the slanted
base, which spaces a stem followed by a round letter (l-a, p-a, b-o, u-a) up to half a gap too tight, so the pairs
cannot be left to their bearings. A pair's loosening may go as far as ITALIC_LOOSE there.

Pairs are measured at Regular and the values apply to every weight. Capitals followed by lowercase are measured over
the x-height only, so a capital's overhang is not mistaken for space. Corrections are limited, never bring two
outlines closer than a clearance at Thin, Regular or the heavy weight, and are skipped inside a dead zone so that
pairs that already agree are left alone. Only pairs where one side leans, overhangs or opens away from the other
(OPEN_RIGHT, OPEN_LEFT), or where a mark is involved, are corrected; the rest keep the spacing their sidebearings
give them, and are only pushed apart if they would come too close. Ligatures take the kerning of their end letters.
The font's own kerning stays; the correction goes on top.

display.py sets Serif tighter at opsz 32. A pair that this brings closer than the clearance gets room back at that
size only, never more than display.py took.

Run after bearings.py and display.py (bun run build does all of them). Rewrites fonts/ComposeSans and fonts/ComposeSerif in place;
running it again replaces its own lookup, so kerning can be redone without rebuilding.
"""
import importlib.util
import json
import math
import os
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

import numpy as np
from fontTools.otlLib import builder as otl
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
from fontTools.varLib import builder as varb
from fontTools.varLib.instancer import instantiateVariableFont

from display import TIGHTEN

ROOT = Path(__file__).resolve().parent.parent
LOWER = "abcdefghijklmnopqrstuvwxyz"
UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
AFTER_LETTER = {"A": ".,", "F": ".,", "L": ".,", "P": ".,", "T": ".,", "V": ".,", "W": ".,", "Y": ".,", "r": ".,",
                "v": ".,", "w": ".,", "y": ".,", "f": "?!"}
LEAST = 6          # corrections smaller than this many units are dropped
MOST_TIGHT = -200  # largest tightening, in units at 1000 per em
MOST_LOOSE = 40    # largest loosening
ITALIC_LOOSE = 160  # largest loosening in the italics, where every pair is corrected and a stem-to-round pair can need it
LEAVE = 0.06       # a correction never leaves less than this (in x-heights) between the outlines
# Least distance between two outlines, in x-heights, measured on a slant as well as across a row (closest). The
# references keep their tightest 2% of letter pairs about 0.04 apart at Regular (the median over the sans; the
# serifs let 2% touch), so that is the floor here; Thin's thinner strokes and the heavy weight's fuller ones keep a
# little less.
CLEAR = 0.04       # at Regular ...
CLEAR_HEAVY = 0.03  # ... at Black, where the strokes fill more of the space
HEAVY = 950
THIN = 100
CLEAR_THIN = 0.035  # ... and at Thin, where open terminals face the next letter
DISPLAY_OPSZ = 32   # the optical size display.py tightens
MASTERS = ("regular", "thin", "black")  # kerning is set per master: Regular aims at the targets, and Thin and Black
                                        # only open up as far as their own clearance needs (a value made for
                                        # Regular left Serif Italic Yö 3 units apart at Black)
# A corrected pair's closest approach stays near what the references give that pair, as a ratio of their own n-n
# or H-H closest approach (sources/kern-closest.json, from kern-targets.py): the optical gap alone let Serif F's
# middle arm run under a's terminal (Fa, 0.04 x-heights apart where every serif reference keeps 0.19 or more) and
# left Sans La and Serif Italic TA twice as open as the references.
CLOSE_LOW = 0.8    # no closer than this share of the references' closest approach ...
CLOSE_HIGH = 1.25  # ... nor further than this share,
CLOSE_SLACK = 0.02  # plus this many x-heights
# Closing a pair up to the references' closest approach may not take its optical gap more than this far below the
# gap target (as a share of it): the closest point alone pulled Serif Tu and f! 17% tighter than the references set
# them, because Serif u's flag serif and the f's hook do not sit where the references' do.
CLOSE_GIVE = 0.06
CLOSEST = ROOT / "sources" / "kern-closest.json"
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
# Checked for collisions too, after the corrections are spread over the accented letters: letters with a stroke or
# a caron off to one side (ł's slash reached 78 units into a Serif Italic Y; ľ's caron hit the next ascender),
# brackets and quotes.
EXTRA = "łŁøØđĐħĦŧŦıȷßæÆœŒþÞðÐ[]{}\u2018\u2019\u201c\u201d\u00ab\u00bb\u2039\u203a*"
REACH = 0.7        # x-heights: two outlines further apart than this, even on a slant, count as this far


def edges(face, g):
    """(left, right) ink at each row of FULL, with -inf/inf where the glyph has none; cached per face."""
    cache = face.__dict__.setdefault("_edges", {})
    if g not in cache:
        left, right = face.profile(g, FULL)
        cache[g] = (np.where(np.isnan(left), np.inf, left), np.where(np.isnan(right), -np.inf, right))
    return cache[g]


def closest(face, ga, gb, adv, hi=None, reach=REACH):
    """Closest approach of the two outlines, in x-heights: across a row, or on a slant between rows up to `reach`
    x-heights apart, since a terminal can hang right over the end of an arm without sharing a row with it (Serif F's
    middle arm under a's terminal). Negative where they overlap on a row; `reach` where they are further apart. A
    capital's top serif and an ascender's flag meet above the x-height, so every row of the full height counts."""
    _, right = edges(face, ga)
    left, _ = edges(face, gb)
    d = left + adv - right
    best = float(np.min(d))
    if best < 0:
        return best / face.xh
    step = FULL[1] - FULL[0]
    for k in range(1, int(reach * face.xh / step) + 1):
        dy = k * step
        if dy >= best:
            break
        for dx in (left[k:] + adv - right[:-k], left[:-k] + adv - right[k:]):
            best = min(best, float(np.min(np.hypot(np.maximum(dx, 0), dy))))
    return min(best / face.xh, reach)


def solve(audit, face, ga, gb, adv, hi, target, most_loose=MOST_LOOSE):
    """The change of advance, within the limits, that gives the pair this optical gap. The gap is capped per row, so
    it falls more slowly than the advance does while the letters are far apart: it is found by bisection."""
    gap = lambda units: audit.gap(face, ga, gb, adv + units, 0, hi)[0]
    low, high = MOST_TIGHT, most_loose
    if gap(low) >= target:
        return low
    if gap(high) <= target:
        return high
    for _ in range(14):
        mid = (low + high) / 2
        low, high = (mid, high) if gap(mid) < target else (low, mid)
    return (low + high) / 2


def base_closest(audit, face):
    """The font's own closest approach of n-n and of H-H, kerning included, in x-heights: what a pair's closest
    approach is read against, as the optical gap is read against kern_base."""
    out = {}
    for kind, pair in (("lc", "nn"), ("uc", "HH")):
        (ga, adv, _), (gb, _, _) = audit.shape(face, pair)
        out[kind] = closest(face, ga, gb, adv)
    return out


def corrections(audit, face, targets, heavy=None, thin=None, close_targets=None, italic=False):
    base = {"lc": audit.kern_base(face, True), "uc": audit.kern_base(face, False)}
    close_base = base_closest(audit, face)
    level = audit.kern_level(audit.pair_ratios(face, set(pair_list()) & set(targets)), targets)
    out = {}
    most_loose = ITALIC_LOOSE if italic else MOST_LOOSE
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
        keep = not (exception or italic) or abs(np.log(max(value, 1e-3) / target)) < DEAD
        units = 0 if keep else solve(audit, face, ga, gb, adv, hi, target, most_loose)
        want = (close_targets or {}).get(a + b)
        if exception and want is not None:  # keep the closest approach near what the references give the pair
            want *= close_base[kind]
            low, high = CLOSE_LOW * want, CLOSE_HIGH * want + CLOSE_SLACK
            while units < most_loose and closest(face, ga, gb, adv + units) < low:
                units += 5
            floor = target * (1 - CLOSE_GIVE)
            while units > MOST_TIGHT and closest(face, ga, gb, adv + units - 5) > high \
                    and audit.gap(face, ga, gb, adv + units - 5, 0, hi)[0] >= floor:
                units -= 5

        stacked = (closest(face, ga, gb, adv + units + 20) - closest(face, ga, gb, adv + units)) * face.xh < 2

        def fits(units):
            after, hit = audit.gap(face, ga, gb, adv + units, 0, hi)
            near = not stacked and closest(face, ga, gb, adv + units, hi) < CLEAR  # moving apart must open a gap
            return not (hit or after < LEAVE and units < 0 or near)

        while units < MOST_REPAIR and not fits(units):  # never leave the pair touching
            units += 5
        values = [round(units)]
        for other, clear in ((thin, CLEAR_THIN), (heavy, CLEAR_HEAVY)):  # Thin and Black open up only if they must
            more = 0
            shaped = audit.shape(other, a + b) if other else None
            if shaped and len(shaped) == 2:
                (oa, o_adv, _), (ob, _, _) = shaped
                near = lambda push: closest(other, oa, ob, o_adv + units + push, reach=clear)
                if near(0) < clear and (near(20) - near(0)) * other.xh >= 2:  # (not when one sits above the other)
                    while more < MOST_REPAIR and near(more) < clear:
                        more += 5
            values.append(round(units) + more)
        if max(abs(v) for v in values) >= LEAST:
            out[(face.name(a), face.name(b))] = tuple(values)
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


def repairs(audit, faces, chars, kerned=lambda a, b: (0, 0, 0), skip=frozenset()):
    """Pairs among chars that come too close at some master, with the kerning `kerned` gives them (per master, on
    top of the font's own): {(glyph, glyph): (regular, thin, black)}, each master pushed apart just enough. faces is
    [(face, clearance in x-heights)] in MASTERS order; pairs in skip were placed by a correction that already
    checked them."""
    chars = [c for c in chars if all(f.name(c) for f, _ in faces)]
    need = {}
    for m, (face, clear) in enumerate(faces):
        adv = shaped_advances(face, chars)
        for a in chars:
            ga = face.name(a)
            for b in chars:
                gb = face.name(b)
                if (ga, gb) in skip or a.isdigit() and b.isdigit():
                    continue  # figures keep their widths, so columns of them still line up
                units = adv[(a, b)] + kerned(ga, gb)[m]
                near = lambda push: closest(face, ga, gb, units + push, reach=clear)
                if near(0) >= clear or (near(20) - near(0)) * face.xh < 2:
                    continue  # clear already, or one sits above the other: moving it along would not open a gap
                push = 5
                while push < MOST_REPAIR and near(push) < clear:
                    push += 5
                need.setdefault((ga, gb), [0, 0, 0])[m] = push
    return {pair: tuple(k + p for k, p in zip(kerned(*pair), push)) for pair, push in need.items()}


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
        out[(face.name(c), space)] = (5 * math.ceil(units / 5),) * 3
    for c, units in need_left.items():
        out[(space, face.name(c))] = (5 * math.ceil(units / 5),) * 3
    return out


def kerns_like(font):
    """({glyph: the glyph it kerns like when it comes first}, {... when it comes second}). An accented letter kerns
    like its plain letter on both sides (before this, every correction missed é, ñ, ü and the rest: Serif Fa was
    -232 and Fà -32). A ligature kerns like its last letter when it comes first and its first letter when it comes
    second: f_i before a period is i before a period."""
    cmap, names = font.getBestCmap(), set(font.getGlyphOrder())
    first, second = {}, {}
    for code, glyph in cmap.items():
        parts = unicodedata.normalize("NFD", chr(code))
        base = cmap.get(ord(parts[0]))
        if len(parts) > 1 and parts[0] in LOWER + UPPER and base and base != glyph \
                and all(unicodedata.combining(c) for c in parts[1:]):
            first[glyph] = second[glyph] = base
    for lig in (n for n in names if "_" in n and all(part in names for part in n.split("_"))):
        first[lig], second[lig] = lig.split("_")[-1], lig.split("_")[0]
    return first, second


def accented(font):
    """Every character whose glyph kerns like a plain letter: the accented letters, for the collision check."""
    first, _ = kerns_like(font)
    return [chr(c) for c, g in sorted(font.getBestCmap().items()) if g in first]


def static_face(audit, path, label, cls, weight=400, opsz=None):
    font = TTFont(path)
    location = {a.axisTag: a.defaultValue for a in font["fvar"].axes}
    location["wght"] = weight
    if opsz:
        location["opsz"] = opsz
    static = Path(tempfile.mkdtemp()) / f"{label}-{weight}.ttf"
    instantiateVariableFont(font, location, inplace=False).save(static)
    face = audit.Face(f"{label} {weight}", cls, static)
    face.xh, face.cap = face.ymax("x"), face.ymax("H")
    return face


def display_room(audit, path, cls, chars, kerned):
    """The room pairs among chars need at the display optical size, on top of the kerning `kerned` gives them at
    every size: {(glyph, glyph): units}. One value serves every weight, the largest any of them needs, up to what
    display.py took, so no pair is set looser at display size than at text size."""
    faces = [(static_face(audit, path, f"display-{weight}", cls, weight, DISPLAY_OPSZ), clear)
             for weight, clear in ((400, CLEAR), (THIN, CLEAR_THIN), (HEAVY, CLEAR_HEAVY))]  # in MASTERS order
    return {pair: min(TIGHTEN, max(need - have for need, have in zip(units, kerned(*pair))))
            for pair, units in repairs(audit, faces, chars, kerned).items()}


def deltas_of(lookup):
    """The variation-store rows (outer index) the lookup's values point at."""
    outer = set()
    for sub in lookup.SubTable:
        records = ([r.Value1 for ps in sub.PairSet for r in ps.PairValueRecord] if sub.Format == 1 else
                   [r.Value1 for c1 in sub.Class1Record for r in c1.Class2Record])
        outer |= {v.XAdvDevice.StartSize for v in records if v is not None and getattr(v, "XAdvDevice", None)}
    return outer


def undo(font):
    """Remove the correction lookup a previous run added (always the last one, in the kern feature), the deltas it
    added to GDEF's variation store (always the last row), and its mark."""
    gpos = font["GPOS"].table
    index = gpos.LookupList.LookupCount - 1
    store = font["GDEF"].table.VarStore
    mine = deltas_of(gpos.LookupList.Lookup[index])
    if mine:
        if mine != {store.VarDataCount - 1}:
            sys.exit("the last variation-store row is not this pass's own: rebuild the fonts first (bun run build)")
        del store.VarData[-1]
        store.VarDataCount = len(store.VarData)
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


def master_values(font, all_values):
    """A function giving the GPOS value for (regular, thin, black[, display]) units: Regular's units, plus a device
    table pointing at one new row of GDEF's variation store with Thin's and Black's differences from it, and the
    units added at the display optical size."""
    axes = [a.axisTag for a in font["fvar"].axes]
    store = font["GDEF"].table.VarStore
    regions = store.VarRegionList.Region

    def region(axis_tag, peak):
        """Index of the region that peaks at axis_tag = peak (normalized) and spans no other axis."""
        for i, r in enumerate(regions):
            spans = [(a.StartCoord, a.PeakCoord, a.EndCoord) for a in r.VarRegionAxis]
            if all(s == ((min(peak, 0), peak, max(peak, 0)) if tag == axis_tag else (0, 0, 0))
                   for tag, s in zip(axes, spans)):
                return i
        new = ot.VarRegion()
        new.VarRegionAxis = []
        for tag in axes:
            axis = ot.VarRegionAxis()
            axis.StartCoord, axis.PeakCoord, axis.EndCoord = (min(peak, 0), peak, max(peak, 0)) if tag == axis_tag \
                else (0, 0, 0)
            new.VarRegionAxis.append(axis)
        new.VarRegionAxisCount = len(axes)
        regions.append(new)
        store.VarRegionList.RegionCount = len(regions)
        return len(regions) - 1

    has_display = any(len(units) > 3 for units in all_values)

    def deltas(units):
        regular, thin, black, *display = units
        return (thin - regular, black - regular) + ((display[0] if display else 0,) if has_display else ())

    rows = sorted({deltas(units) for units in all_values if any(deltas(units))})
    index = {}
    if rows:
        regions_used = [region("wght", -1), region("wght", 1)] + ([region("opsz", 1)] if has_display else [])
        store.VarData.append(varb.buildVarData(regions_used, [list(row) for row in rows], optimize=False))
        store.VarDataCount = len(store.VarData)
        outer = store.VarDataCount - 1
        index = {row: (outer, inner) for inner, row in enumerate(rows)}

    def value(units):
        fields = {"XAdvance": units[0]}
        if deltas(units) in index:
            device = ot.Device()
            device.StartSize, device.EndSize = index[deltas(units)]
            device.DeltaFormat = 0x8000
            fields["XAdvDevice"] = device
        return otl.buildValue(fields), None
    return value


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
    close = json.loads(CLOSEST.read_text())[cls] if CLOSEST.exists() else None
    if close is None:
        sys.exit(f"{CLOSEST.relative_to(ROOT)} is missing: run scripts/kern-targets.py")
    faces = [(face, CLEAR), (thin, CLEAR_THIN), (heavy, CLEAR_HEAVY)]  # in MASTERS order
    fixes = corrections(audit, face, targets[cls], heavy, thin, close, italic="Italic" in path.name)
    pushed = repairs(audit, faces, TOUCHING, skip=set(fixes))
    fixes.update(pushed)
    spaced = word_space(face)
    fixes.update(spaced)
    # The corrections are made on plain letters and spread by class to the accented letters and ligatures that
    # kern like them. Where an accent, a stroke or a caron then comes too close, that pair gets its own value.
    first, second = kerns_like(font)
    kerned = lambda a, b: fixes.get((first.get(a, a), second.get(b, b)), (0, 0, 0))
    alone = repairs(audit, faces, TOUCHING + "".join(accented(font)) + EXTRA, kerned)
    alone = {pair: units for pair, units in alone.items() if units != kerned(*pair)}
    if cls == "serif":
        final = lambda a, b: alone.get((a, b), kerned(a, b))
        room = display_room(audit, source, cls, TOUCHING + "".join(accented(font)) + EXTRA, final)
        alone.update({pair: final(*pair) + (units,) for pair, units in room.items()})
    order = font.getReverseGlyphMap()
    value = master_values(font, list(fixes.values()) + list(alone.values()))
    members = {}  # class member lists, by the glyph the class kerns like, for each side
    for side, like in ((0, first), (1, second)):
        for glyph in order:
            members.setdefault((side, like.get(glyph, glyph)), []).append(glyph)
    classes = {(tuple(sorted(members[(0, a)])), tuple(sorted(members[(1, b)]))): value(units)
               for (a, b), units in fixes.items() if (0, a) in members and (1, b) in members}
    if classes:
        gpos = font["GPOS"].table
        # a pair listed on its own is found first; any other pair falls through to the classes
        subtables = ([otl.buildPairPosGlyphsSubtable({p: value(u) for p, u in alone.items()}, order)] if alone else [])
        subtables.append(otl.buildPairPosClassesSubtable(classes, order))
        lookup = otl.buildLookup(subtables)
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
    tight = sum(1 for u in fixes.values() if u[0] < 0)
    print(f"{path.relative_to(ROOT)}: {len(fixes)} pairs corrected ({tight} tightened, {len(fixes) - tight} loosened,"
          f" {len(pushed)} of them only pushed apart, {len(spaced)} against the word space), spread to accented"
          f" letters and ligatures, with {len(alone)} pairs listed on their own (an accent or stroke came too close,"
          f" or display spacing did)")


if __name__ == "__main__":
    audit = load_audit()
    for family in sys.argv[1:] or FAMILIES:
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            apply(path, audit)
