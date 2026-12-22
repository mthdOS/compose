#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Release Compose Sans and Compose Mono from the compiled base fonts in sources/base/.

The name table changes, and glyphs whose heavy master numbers its outline points differently from the Regular
master are renumbered to match, and `l` gets a tail so it is not mistaken for I or 1 (see masters.py). Mono also gets vertical metrics that agree across tables (fit_mono). Features are the base fonts' as shipped.
Writes fonts/<Family>/variable/*.ttf and fonts/<Family>/webfonts/*.woff2.
"""
from pathlib import Path

from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram

from masters import prepare

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources" / "base"
CREDIT = "Based on a typeface by Matthew Blode, used under the SIL Open Font License 1.1."
VERSION = "0.200"
LICENSE_TEXT = "This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org"
LICENSE_URL = "https://openfontlicense.org"
PREP = bytes.fromhex("b801ff85b0048d")  # the usual program for an unhinted font: keep dropout control on, set nothing else


def rename(font, family, italic):
    name, ps = font["name"], family.replace(" ", "")
    old = (name.getDebugName(6) or "").split("-")[0]  # the base family's PostScript prefix, before it is renamed
    style, ps_style = ("Italic", "-Italic") if italic else ("Regular", "-Regular")
    for nid in (7, 11, 16, 17, 21, 22, 25):
        name.removeNames(nameID=nid)
    upstream = name.getDebugName(0) or "Copyright 2026 Matthew Blode"
    values = {0: f"{upstream}. Modifications copyright 2026 Pages", 1: family, 2: style,
              3: f"{VERSION};{ps}{ps_style}", 4: f"{family} {style}", 5: f"Version {VERSION}",
              6: ps + ps_style, 8: "Pages", 10: CREDIT, 13: LICENSE_TEXT, 14: LICENSE_URL}
    for nid, value in values.items():
        name.setName(value, nid, 3, 1, 0x409)
    for rec in [r for r in name.names if r.platformID == 1]:
        name.names.remove(rec)
    if "STAT" in font:
        font["STAT"].table.ElidedFallbackNameID = 2
    font["head"].fontRevision = float(VERSION)
    font["OS/2"].fsType = 0  # the OFL allows embedding: every family says so, not just some
    if "gasp" not in font:  # smooth at every size, as the other families already are
        font["gasp"] = newTable("gasp")
        font["gasp"].version = 1
        font["gasp"].gaspRange = {0xFFFF: 0x000F}
    if "prep" not in font:
        font["prep"] = newTable("prep")
        font["prep"].program = ttProgram.Program()
        font["prep"].program.fromBytecode(PREP)
    for rec in name.names:  # named instances keep the base PostScript names otherwise
        text = rec.toUnicode()
        if old and text.startswith(old + "-"):
            rec.string = ps + text[len(old):]
    name.removeUnusedNames(font)


def fit_mono(font):
    """Make Compose Mono's vertical metrics agree across tables, as the other families' do: the typographic ascender,
    descender and gap equal hhea's, Use Typo Metrics is on, and the Windows ascent and descent cover the tallest and
    deepest glyph, so Windows neither clips nor spaces lines differently from macOS. (The spacing accents get the
    cell's width in bearings.py, after the accented letters have been built from them.)"""
    glyf = font["glyf"]
    os2, hhea = font["OS/2"], font["hhea"]
    top = max(glyf[n].yMax for n in font.getGlyphOrder() if glyf[n].numberOfContours)
    bottom = min(glyf[n].yMin for n in font.getGlyphOrder() if glyf[n].numberOfContours)
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = hhea.ascent, hhea.descent, hhea.lineGap
    os2.fsSelection |= 1 << 7
    os2.usWinAscent, os2.usWinDescent = max(hhea.ascent, top), max(-hhea.descent, -bottom)


def release(src, family, italic, axes):
    font = TTFont(SRC / src)
    rename(font, family, italic)
    print(f"{src}: prepared {' '.join(prepare(font)) or 'nothing'}")
    if not axes:
        fit_mono(font)
    ps, folder = family.replace(" ", ""), ROOT / "fonts" / family.replace(" ", "")
    stem = f"{ps}{'-Italic' if italic else ''}"
    ttf = folder / "variable" / (f"{stem}[{axes}].ttf" if axes else f"{stem}.ttf")
    woff2 = folder / "webfonts" / f"{ps}-Variable{'Italic' if italic else ''}.woff2"
    for path, flavor in ((ttf, None), (woff2, "woff2")):
        path.parent.mkdir(parents=True, exist_ok=True)
        font.flavor = flavor
        font.save(path)
        print(path.relative_to(ROOT))


release("base-variable.ttf", "Compose Sans", False, "opsz,wght")
release("base-variable-italic.ttf", "Compose Sans", True, "opsz,wght")
release("base-mono.ttf", "Compose Mono", False, None)
