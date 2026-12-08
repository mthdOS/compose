#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Put every accented letter's body back in step with its plain letter.

The base font draws each accented letter (é ñ ü ç ...) as a copy of the plain letter's outline with the accent beside
it, not as a reference to it. Everything drawn on the plain letters (serifs, thinner horizontals, tilted stress, open
mouths, faired curves) therefore never reached the accented ones: Serif's é had no serifs and Sans's é still had the
old closed eye. This pass finds, in the base font, which contours of each accented glyph are the plain letter's, and
swaps them for the plain letter as it is now, moved by however far the letter's body moved. The accent contours stay
as they are. Advance widths follow the plain letter.

Run after fair.py and before bearings.py (bun run build does all of them). Rewrites Sans and Serif in place.
"""
import sys
import unicodedata
from pathlib import Path

from fontTools.ttLib import TTFont

from masters import contours, prepare, put, split_masters

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources" / "base"
FAMILIES = ("ComposeSans", "ComposeSerif")
MARK = "Accents matched."
SAME = 1.0  # units: two contours are the same drawing when no point differs by more than this


def same(a, b):
    return len(a) == len(b) and all(abs(p[0] - q[0]) <= SAME and abs(p[1] - q[1]) <= SAME and p[2] == q[2]
                                    for p, q in zip(a, b))


def centre(rows):
    xs = [p[0] for p in rows]
    return (min(xs) + max(xs)) / 2


def rebuild(path):
    font = TTFont(path)
    name = font["name"]
    if MARK in (name.getDebugName(10) or ""):
        sys.exit(f"{path.name} is already matched: rebuild it first (bun run build)")
    original = TTFont(SRC / ("base-variable-italic.ttf" if "Italic" in path.stem else "base-variable.ttf"))
    prepare(original)  # the same corrections the family was built from, so the plain letters' old outlines line up
    before = (original, *split_masters(original))
    now = (font, *split_masters(font))
    cmap, glyf = font.getBestCmap(), font["glyf"]
    changed = []
    for cp, accented in sorted(cmap.items()):
        parts = unicodedata.normalize("NFD", chr(cp))
        if len(parts) < 2 or not parts[0].isalpha() or ord(parts[0]) > 127 or ord(parts[0]) not in cmap:
            continue
        plain = cmap[ord(parts[0])]
        if glyf[accented].isComposite() or glyf[plain].isComposite() or not glyf[accented].numberOfContours:
            continue
        if accented not in original["glyf"].keys() or accented not in font["gvar"].variations:
            continue
        old_plain = [contours(m["glyf"][plain], m["glyf"]) for m in before]
        old_accented = [contours(m["glyf"][accented], m["glyf"]) for m in before]
        found = [[j for j, c in enumerate(old_accented[0]) if same(c, b)] for b in old_plain[0]]
        if not old_plain[0] or any(len(f) != 1 for f in found):
            continue  # the accented letter is not a copy of the plain one with something added
        body = {f[0] for f in found}
        marks = [j for j in range(len(old_accented[0])) if j not in body]
        cur_plain = [contours(m["glyf"][plain], m["glyf"]) for m in now]
        cur_accented = [contours(m["glyf"][accented], m["glyf"]) for m in now]
        if len(cur_accented[0]) != len(old_accented[0]) or len(cur_plain[0]) < len(old_plain[0]):
            continue
        new = [tuple(cur_plain[k][i] for k in range(3)) for i in range(len(cur_plain[0]))]
        for j in marks:
            moved = []
            for k in range(3):
                dx = centre(cur_plain[k][0]) - centre(old_plain[k][0])  # the letter's body moved this far sideways
                moved.append([(x + dx, y, on) for x, y, on in cur_accented[k][j]])
            new.append(tuple(moved))
        put(font, accented, new, [m["hmtx"][plain][0] for m in now])
        changed.append(chr(cp))
    if changed and "HVAR" in font:
        del font["HVAR"]  # advances live in gvar's phantom points
    for rec in [r for r in name.names if r.nameID == 10]:
        rec.string = f"{rec.toUnicode()} {MARK}"
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {len(changed)} accented letters matched to their plain letters")


if __name__ == "__main__":
    for family in FAMILIES:
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            rebuild(path)
