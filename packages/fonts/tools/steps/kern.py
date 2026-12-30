"""Kern Compose Sans and Serif toward the spacing that well-spaced fonts give each pair.

This pass measures the optical gap of every pair of letters (the mean distance between the two outlines over the rows
both letters occupy, each distance capped at half an x-height) as a ratio of the font's own base gap (the mean of n-n and
o-o, or of H-H and O-O when a capital is involved), and adds one correcting kern lookup that brings each pair to the ratio
the reference fonts give it: the median of the serif references for Serif, of the sans references for Sans, and of their
italics for the italics (sources/kern-pairs.json, from targets.py). The ratios are scaled by how loose or tight the
font sets its pairs overall (pairs_lib.kern_level), since that is the font's own spacing and not kerning's to change.

Pairs where one side leans, overhangs or opens away from the other (OPEN_RIGHT, OPEN_LEFT), or where a mark is involved,
are brought to their target. The rest keep the spacing their sidebearings give them unless that is more than BEARINGS
units off (Serif's g before a stem, two straight capitals). In the italics every pair is brought to its target: their
sidebearings come from the slanted base, which spaces a stem followed by a round letter (l-a, p-a, b-o, u-a) up to half a
gap too tight.

Pairs are corrected at Regular, and Thin and Black take the same value unless it leaves the pair more than ENDS units off
its target there, when they get their own. Capitals followed by lowercase are measured over the x-height only, so a
capital's overhang is not mistaken for space. Corrections are limited, never bring two outlines closer than a clearance at
Thin, Regular or Black, and are skipped inside a dead zone so that pairs that already agree are left alone. Ligatures take
the kerning of their end letters. The font's own kerning stays; the correction goes on top.

display.py sets Serif tighter at opsz 32. A pair that this brings closer than the clearance gets room back at that size
only, never more than display.py took.

Run after bearings.py and display.py (bun run build does all of them). Rewrites fonts/ComposeSans and fonts/ComposeSerif
in place; running it again replaces its own lookup, so kerning can be redone without rebuilding. pair_check.py checks the
result.
"""
import json
import math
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

from tools.steps.display import TIGHTEN

from tools.lib.fonts import ROOT, each, font_paths, save
from tools.lib.face import Face, shape, LOWER, UPPER
from tools.lib.pairs import FULL, TOUCHING, EXTRA, closest, shaped_advances, pair_list
from tools.lib import pairs as pairs_lib

LEAST = 6          # corrections smaller than this many units are dropped
MOST_TIGHT = -200  # largest tightening, in units at 1000 per em
MOST_LOOSE = 160   # largest loosening: an italic stem-to-round pair (l-a, b-o) can need as much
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
MASTERS = ("regular", "thin", "black")  # kerning is set per master (a value made for Regular left Serif Italic Yö 3
                                        # units apart at Black)
# A corrected pair's closest approach stays near what the references give that pair, as a ratio of their own n-n
# or H-H closest approach (sources/kern-closest.json, from targets.py): the optical gap alone let Serif F's
# middle arm run under a's terminal (Fa, 0.04 x-heights apart where every serif reference keeps 0.19 or more) and
# left Sans La and Serif Italic TA twice as open as the references.
CLOSE_LOW = 0.8    # no closer than this share of the references' closest approach ...
CLOSE_HIGH = 1.25  # ... nor further than this share,
CLOSE_SLACK = 0.02  # plus this many x-heights
# Closing a pair up to the references' closest approach may not take its optical gap more than this far below the
# gap target (as a share of it): the closest point alone pulled Serif Tu and f! 17% tighter than the references set
# them, because Serif u's flag serif and the f's hook do not sit where the references' do.
CLOSE_GIVE = 0.06
CLOSE_MOST = 16.0  # units: opening a pair up to the closest approach stops when its gap is this much over its target
CLOSEST = ROOT / "sources" / "kern-closest.json"
PAIRS = ROOT / "sources" / "kern-pairs.json"
MOST_REPAIR = 150  # a pair whose closest approach is too small is pushed apart by at most this much
# Sides that sidebearings cannot space, because they lean, overhang or open away from the next letter. Following the
# sidebearing method (round and straight sides are spaced by their bearings, and kerning is for the exceptions), a
# pair is brought to its target when one of these faces the other letter, or a mark is involved. Any other pair is left
# alone where its bearings come near the target.
OPEN_RIGHT = set("frtkvwxyAFKLPRTVWXY")
OPEN_LEFT = set("jvwxyAJTVWXY")
# Sides with a mouth. The optical gap runs into it, so the wider a letter opens, the more space it would seem to leave
# before the next one. Both the references and the font are measured with these mouths closed MOUTH_DEPTH x-heights in.
MOUTH_RIGHT = set("ceszCEGSZ")
MOUTH_LEFT = set("aszSZ")
MOUTH_DEPTH = 0.12
DEAD = 0.03        # a pair within this (as |log| of its gap over the target) of its target is left alone
FOLLOWS = 0.4      # units of gap that a unit more of advance must bring for a pair to be opened further
BEARINGS = 8.0     # units: a pair with no open side is left to its bearings when they put it this close to its target
ENDS = 8.0         # units: Thin and Black keep Regular's correction where it puts the pair this close to its target
MARK = "Kerning balanced."
FAMILIES = ("ComposeSans", "ComposeSerif")


def height(face, a, b):
    """Rows a pair is read over: up to cap height for two capitals or a capital and a mark, else to the x-height."""
    return face.cap if a.isupper() and (b.isupper() or b in pairs_lib.PUNCT) else face.xh


def mouths(a, b, italic=False):
    """Which of the pair's facing sides open a mouth: (first letter's right, second letter's left)."""
    return a in MOUTH_RIGHT, b in MOUTH_LEFT and not (italic and b == "a")


def optical(face, ga, gb, adv, hi, mouths=(False, False)):
    """(optical gap in x-heights, touching) of two glyphs, as pairs_lib.gap measures it, with each glyph's sides cached. A
    side with a mouth is read as if the mouth were closed MOUTH_DEPTH in from the letter's furthest point."""
    cache = face.__dict__.setdefault("_sides", {})
    rows = np.arange(0, hi, 5.0)
    slant = math.tan(math.radians(-face.font["post"].italicAngle))

    def side(g, right, closed):
        if (g, right, closed, hi) not in cache:
            x = face.profile(g, rows)[right]
            if closed:
                upright, deep = x - slant * rows, MOUTH_DEPTH * face.xh
                x = (np.maximum(upright, np.nanmax(upright) - deep) if right else
                     np.minimum(upright, np.nanmin(upright) + deep)) + slant * rows
            cache[(g, right, closed, hi)] = x
        return cache[(g, right, closed, hi)]

    deep = pairs_lib.DEPTH * face.xh
    d = side(gb, 0, mouths[1]) + adv - side(ga, 1, mouths[0])
    return float(np.mean(np.clip(np.where(np.isnan(d), deep, d), -deep, deep)) / face.xh), bool(np.any(d < 0))


def follows(face, ga, gb, adv, hi, mouths=(False, False)):
    """Whether opening the pair further still widens its optical gap. Each row counts up to pairs_lib.DEPTH only, so a pair
    whose letters face each other across a hollow (a T before a b, a K before an f) soon reads as open as it can."""
    wider, now = (optical(face, ga, gb, adv + units, hi, mouths)[0] for units in (5, 0))
    return (wider - now) * face.xh > 5 * FOLLOWS


def solve(face, ga, gb, adv, hi, target, mouths=(False, False), start=0):
    """The change of advance, within the limits, that gives the pair this optical gap, found by bisection because the gap
    changes more slowly than the advance. A pair is opened beyond `start` only while its gap follows."""
    gap = lambda units: optical(face, ga, gb, adv + units, hi, mouths)[0]
    low, high = MOST_TIGHT, start
    if gap(start) < target:
        low = start
        while high < MOST_LOOSE and gap(high) < target and follows(face, ga, gb, adv + high, hi, mouths):
            high += 5
        if gap(high) <= target:
            return high
    elif gap(low) >= target:
        return low
    for _ in range(14):
        mid = (low + high) / 2
        low, high = (mid, high) if gap(mid) < target else (low, mid)
    return (low + high) / 2


def base_closest(face):
    """The font's own closest approach of n-n and of H-H, kerning included, in x-heights: what a pair's closest
    approach is read against, as the optical gap is read against kern_base."""
    out = {}
    for kind, pair in (("lc", "nn"), ("uc", "HH")):
        (ga, adv, _), (gb, _, _) = shape(face, pair)
        out[kind] = closest(face, ga, gb, adv)
    return out


def spacing_targets(path, cls, italic=False):
    """{pair: ratio the reference fonts give it}, from kern-pairs.json or kern-closest.json."""
    if not path.exists():
        sys.exit(f"{path.relative_to(ROOT)} is missing: run tools/targets.py")
    return json.loads(path.read_text())[cls + ("-italic" if italic else "")]


def aims(face, targets, italic=False):
    """Every pair with a target as the font sets it now, and the gap it should have: {pair: (advance of the first
    letter, rows, gap, target gap)}. The targets are scaled to the font's own gaps and to how loose it is overall."""
    pairs = [p for p in pair_list() if p in targets and all(face.name(c) for c in p)]
    adv = shaped_advances(face, sorted({c for p in pairs for c in p} | set("nHO")))
    gap = lambda a, b: optical(face, face.name(a), face.name(b), adv[(a, b)], height(face, a, b),
                               mouths(a, b, italic))[0]
    small = lambda p: p[0].islower() and p[1].islower()
    base = {True: math.sqrt(gap("n", "n") * gap("o", "o")), False: math.sqrt(gap("H", "H") * gap("O", "O"))}
    now = {p: gap(*p) for p in pairs}
    level = pairs_lib.kern_level({p: max(g, 0.02) / base[small(p)] for p, g in now.items()}, targets)
    return {p: (adv[tuple(p)], height(face, *p), g,
                min(pairs_lib.DEPTH, targets[p] * base[small(p)] * math.exp(level[small(p)])))
            for p, g in now.items()}


def corrections(faces, targets, close_targets, italic=False):
    """{(glyph, glyph): (regular, thin, black)} units that bring each pair to its target. faces is
    [(face, clearance in x-heights)] in MASTERS order."""
    set_as = [aims(f, targets, italic) for f, _ in faces]
    close_base = base_closest(faces[0][0])
    out = {}
    for pair in set_as[0]:
        a, b = pair
        # a pair with no open side is spaced by its bearings, and is corrected only when those leave it plainly off
        exception = a in OPEN_RIGHT or b in OPEN_LEFT or a in pairs_lib.PUNCT or b in pairs_lib.PUNCT
        open_sides = mouths(a, b, italic)
        values = []
        for (face, clear), aim in zip(faces, set_as):
            adv, hi, value, target = aim[pair]
            ga, gb = face.name(a), face.name(b)
            gap = lambda units: optical(face, ga, gb, adv + units, hi, open_sides)[0]
            if not values:
                units = 0
                near = abs(math.log(max(value, 1e-3) / target)) < DEAD if exception or italic else \
                    abs(value - target) * face.xh < BEARINGS
            else:  # Thin and Black take Regular's correction, unless it leaves the pair plainly off its target there
                units = values[0]
                near = abs(gap(units) - target) * face.xh < ENDS
            if not near:
                units = solve(face, ga, gb, adv, hi, target, open_sides, units)
            want = close_targets.get(pair)
            if exception and want is not None and not values:  # keep the nearest points near what the references give
                want *= close_base["lc" if a.islower() and b.islower() else "uc"]
                low, high = CLOSE_LOW * want, CLOSE_HIGH * want + CLOSE_SLACK
                most = target + CLOSE_MOST / face.xh
                while units < MOST_LOOSE and closest(face, ga, gb, adv + units) < low and gap(units + 5) <= most:
                    units += 5
                floor = target * (1 - CLOSE_GIVE)
                while units > MOST_TIGHT and closest(face, ga, gb, adv + units - 5) > high and gap(units - 5) >= floor:
                    units -= 5
            values.append(round(clear_of(face, ga, gb, adv, hi, units, clear)))
        if max(abs(v) for v in values) >= LEAST:
            face = faces[0][0]
            out[(face.name(a), face.name(b))] = tuple(values)
    return out


def clear_of(face, ga, gb, adv, hi, units, clear):
    """The units, or as many more as keep the two outlines apart."""
    apart = lambda units: closest(face, ga, gb, adv + units, reach=max(clear, 0.1))
    stacked = (closest(face, ga, gb, adv + units + 20) - closest(face, ga, gb, adv + units)) * face.xh < 2

    def fits(units):
        after, hit = optical(face, ga, gb, adv + units, hi)
        near = not stacked and apart(units) < clear  # moving the letters apart must open a gap
        return not (hit or after < LEAVE and units < 0 or near)

    most = units + MOST_REPAIR
    while units < most and not fits(units):
        units += 5
    return units


def repairs(faces, chars, kerned=lambda a, b: (0, 0, 0), skip=frozenset()):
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


def static_face(path, label, cls, weight=400, opsz=None):
    font = TTFont(path)
    location = {a.axisTag: a.defaultValue for a in font["fvar"].axes}
    location["wght"] = weight
    if opsz:
        location["opsz"] = opsz
    static = Path(tempfile.mkdtemp()) / f"{label}-{weight}.ttf"
    instantiateVariableFont(font, location, inplace=False).save(static)
    face = Face(f"{label} {weight}", cls, static)
    face.xh, face.cap = face.ymax("x"), face.ymax("H")
    return face


def display_room(path, cls, chars, kerned):
    """The room pairs among chars need at the display optical size, on top of the kerning `kerned` gives them at
    every size: {(glyph, glyph): units}. One value serves every weight, the largest any of them needs, up to what
    display.py took, so no pair is set looser at display size than at text size."""
    faces = [(static_face(path, f"display-{weight}", cls, weight, DISPLAY_OPSZ), clear)
             for weight, clear in ((400, CLEAR), (THIN, CLEAR_THIN), (HEAVY, CLEAR_HEAVY))]  # in MASTERS order
    return {pair: min(TIGHTEN, max(need - have for need, have in zip(units, kerned(*pair))))
            for pair, units in repairs(faces, chars, kerned).items()}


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


def apply(path):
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
    italic = "Italic" in path.name
    face = static_face(source, cls, cls)
    heavy = static_face(source, "heavy", cls, HEAVY)
    thin = static_face(source, "thin", cls, THIN)
    faces = [(face, CLEAR), (thin, CLEAR_THIN), (heavy, CLEAR_HEAVY)]  # in MASTERS order
    fixes = corrections(faces, spacing_targets(PAIRS, cls, italic), spacing_targets(CLOSEST, cls, italic), italic)
    pushed = repairs(faces, TOUCHING, skip=set(fixes))
    fixes.update(pushed)
    spaced = word_space(face)
    fixes.update(spaced)
    # The corrections are made on plain letters and spread by class to the accented letters and ligatures that
    # kern like them. Where an accent, a stroke or a caron then comes too close, that pair gets its own value.
    first, second = kerns_like(font)
    kerned = lambda a, b: fixes.get((first.get(a, a), second.get(b, b)), (0, 0, 0))
    alone = repairs(faces, TOUCHING + "".join(accented(font)) + EXTRA, kerned)
    alone = {pair: units for pair, units in alone.items() if units != kerned(*pair)}
    if cls == "serif":
        final = lambda a, b: alone.get((a, b), kerned(a, b))
        room = display_room(source, cls, TOUCHING + "".join(accented(font)) + EXTRA, final)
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
    save(font, path)
    tight = sum(1 for u in fixes.values() if u[0] < 0)
    print(f"{path.relative_to(ROOT)}: {len(fixes)} pairs corrected ({tight} tightened, {len(fixes) - tight} loosened,"
          f" {len(pushed)} of them only pushed apart, {len(spaced)} against the word space), spread to accented"
          f" letters and ligatures, with {len(alone)} pairs listed on their own (an accent or stroke came too close,"
          f" or display spacing did)")


def main():
    each(apply, font_paths(*FAMILIES))
