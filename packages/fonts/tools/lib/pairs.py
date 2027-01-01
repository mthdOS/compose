"""The space between two letters, measured the same way in every font.

Two numbers describe a pair. The optical gap is the mean distance between the two outlines over the rows both letters
share: how open the pair looks. The closest approach is the shortest distance between them, across a row or on a
slant: whether they are about to touch. Both are in x-heights.

`kern_targets` has the gap that well-spaced fonts of the same type give each pair. The kerning step aims at it and the
kerning check holds the fonts to it.
"""
import json
import math
import subprocess

import numpy as np

from tools.lib.face import LOWER, UPPER, shape
from tools.lib.fonts import SOURCES

DEPTH = 0.5  # optical gaps are measured down to half an x-height into the space; farther than that does not count
PUNCT = ".,?!"
TARGETS = SOURCES / "kern-targets.json"   # gap ratios of the reference fonts, from tools/targets.py
CLOSEST = SOURCES / "kern-closest.json"   # their closest approaches, from the same command
KERN = ("AV AW AT AY LT LV LY LW PA P. P, FA F. TA TO Ta Te To Tr Ts Tu Tw Ty VA Va Ve Vo WA Wa We Wo YA Ya Ye Yo Yu "
        "RT RV KO LO r. r, ky yo ye y. w. v. wa va ov ox xo f? f! rv").split()
AFTER_LETTER = {"A": ".,", "F": ".,", "L": ".,", "P": ".,", "T": ".,", "V": ".,", "W": ".,", "Y": ".,", "r": ".,",
                "v": ".,", "w": ".,", "y": ".,", "f": "?!"}


def pair_list():
    pairs = [a + b for a in LOWER for b in LOWER] + [a + b for a in UPPER for b in UPPER + LOWER]
    return pairs + [a + p for a, ps in AFTER_LETTER.items() for p in ps]


def gap(face, left, right, advance, lo, hi):
    """Optical gap between two glyphs, in x-heights: mean distance across the rows, each capped at DEPTH."""
    rows = np.arange(lo, hi, 5.0)
    lx, lr = face.profile(left, rows)
    rl, _ = face.profile(right, rows)
    xh = face.xh
    d = rl + advance - lr
    d = np.where(np.isnan(d), DEPTH * xh, np.minimum(d, DEPTH * xh))
    return float(np.mean(np.maximum(d, -DEPTH * xh)) / xh), bool(np.any(d < 0))


def kern_gap(face, text, features=""):
    """(optical gap, touching) of a pair the way kerning sees it: over the rows both letters share at body height.
    Two capitals, or a capital and a mark, are read up to cap height; anything with a lowercase letter only up to
    the x-height, so a capital's overhang above a lowercase letter is not taken for space."""
    glyphs = shape(face, text, features)
    if len(glyphs) != 2:
        return None
    (a, adv_a, _), (b, _, _) = glyphs
    tall = text[0].isupper() and (text[1].isupper() or text[1] in PUNCT)
    return gap(face, a, b, adv_a, 0, face.cap if tall else face.xh)


def kern_base(face, lower):
    """The gap a pair is compared with: the geometric mean of n-n and o-o (H-H and O-O for anything with a
    capital), so a font that sets its rounds a little closer or wider than its stems is not read as mis-kerned."""
    bases = face.__dict__.setdefault("_kern_base", {})
    if lower not in bases:
        a, b = ("nn", "oo") if lower else ("HH", "OO")
        bases[lower] = math.sqrt(kern_gap(face, a)[0] * kern_gap(face, b)[0])
    return bases[lower]


def kern_ratio(face, text, features=""):
    """A pair's kerning gap as a share of the font's kern_base."""
    got = kern_gap(face, text, features)
    if got is None:
        return None
    return max(got[0], 0.02) / kern_base(face, text[0].islower() and text[1].islower()), got[1]


def pair_sequence(pairs):
    """One string that contains every pair as neighbours: a walk through every ordered pair of letters, then the
    rest, each pair on its own between spaces."""
    letters = sorted({c for p in pairs for c in p if c.isalpha()})
    todo, walk, stack = {c: list(letters) for c in letters}, [], [letters[0]]
    while stack:
        if todo[stack[-1]]:
            stack.append(todo[stack[-1]].pop())
        else:
            walk.append(stack.pop())
    rest = [p for p in pairs if not (p[0].isalpha() and p[1].isalpha())]
    return "".join(reversed(walk)) + " " + " ".join(rest)


def pair_ratios(face, pairs):
    """Each pair's kern_ratio, from one shaping run (ligatures off, so every letter keeps its own glyph)."""
    text = pair_sequence(pairs)  # passed on stdin: Linux takes at most 128 KB in one argument
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names",
           "--features=-liga,-clig,-dlig,-calt,-rlig"]
    out = json.loads(subprocess.run(cmd, input=text, capture_output=True, text=True, check=True).stdout)
    if len(out) != len(text):
        raise ValueError(f"{face.label}: shaping merged glyphs, so the pairs cannot be read off")
    found = {}
    for i in range(len(text) - 1):
        p = text[i:i + 2]
        if p not in pairs or p in found:
            continue
        a, b = face.order[out[i]["g"]], face.order[out[i + 1]["g"]]
        tall = p[0].isupper() and (p[1].isupper() or p[1] in PUNCT)
        got = gap(face, a, b, out[i]["ax"] * face.k, 0, face.cap if tall else face.xh)[0]
        found[p] = max(got, 0.02) / kern_base(face, p[0].islower() and p[1].islower())
    return found


def kern_level(ratios, targets):
    """How much looser (above 0) or tighter than the references a font sets its pairs overall, as the median log
    ratio over every pair with a target, for lowercase pairs and for pairs with a capital apart. Kerning corrects a
    pair's departure from this level, not the level itself: that is the font's own spacing, set by its sidebearings."""
    out = {}
    for lower in (True, False):
        logs = [math.log(r / targets[p]) for p, r in ratios.items()
                if p in targets and (p[0].islower() and p[1].islower()) == lower]
        out[lower] = float(np.median(logs)) if logs else 0.0
    return out


def kern_targets():
    return json.loads(TARGETS.read_text()) if TARGETS.exists() else None


def pair_gap(face, text, features=""):
    glyphs = shape(face, text, features)
    if len(glyphs) != 2:
        return None
    (a, adv_a, _), (b, _, _) = glyphs
    both_lower = text[0].islower() and text[1].islower()
    hi = face.xh if both_lower else face.cap
    return gap(face, a, b, adv_a, 0, hi)


def pair_spacing(face, a, b):
    """(optical gap in x-heights, touching), glyphs, advance of a, rows used, for the pair as the font sets it now."""
    shaped = shape(face, a + b)
    if len(shaped) != 2:
        return None
    (ga, adv, _), (gb, _, _) = shaped
    tall = a.isupper() and (b.isupper() or b in PUNCT)
    hi = face.cap if tall else face.xh
    return gap(face, ga, gb, adv, 0, hi), ga, gb, adv, hi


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


def closest(face, ga, gb, adv, reach=REACH):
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


def shaped_advances(face, chars):
    """Advance of each first letter next to each second one, kerning included: {(a, b): units}, from one shaping run
    over a walk through every ordered pair."""
    todo, walk, stack = {c: list(chars) for c in chars}, [], [chars[0]]
    while stack:
        if todo[stack[-1]]:
            stack.append(todo[stack[-1]].pop())
        else:
            walk.append(stack.pop())
    text = "".join(reversed(walk))  # passed on stdin: Linux takes at most 128 KB in one argument
    cmd = ["hb-shape", f"--font-file={face.path}", "--output-format=json", "--no-glyph-names",
           "--features=-liga,-clig,-dlig,-calt"]
    out = json.loads(subprocess.run(cmd, input=text, capture_output=True, text=True, check=True).stdout)
    return {(text[i], text[i + 1]): out[i]["ax"] * face.k for i in range(len(text) - 1)}
