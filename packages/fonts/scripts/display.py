#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Space Compose Serif tighter at its display optical size.

At opsz 32 every glyph with ink is TIGHTEN units narrower than at opsz 14, and sizes between interpolate. Browsers
set opsz to the CSS font size (font-optical-sizing: auto), so large headings need no negative letter-spacing. Only
advances change: outlines, left sidebearings and mark anchors are the same at every size. Spaces keep their width,
except the figure space, which stays as wide as the figures.

Run before kern.py (bun run build does), which gives back room to pairs this spacing brings too close. Rewrites
fonts/ComposeSerif/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.TupleVariation import TupleVariation

ROOT = Path(__file__).resolve().parent.parent
TIGHTEN = 20           # units at 1000 per em: 0.02em
FIGURE_SPACE = 0x2007


def tighten(path):
    font = TTFont(path)
    if "HVAR" in font:
        sys.exit(f"{path.name} has an HVAR table, which would override the advances written here")
    glyf, gvar, hmtx = font["glyf"], font["gvar"], font["hmtx"]
    figure_space = font.getBestCmap().get(FIGURE_SPACE)
    count = 0
    for name in font.getGlyphOrder():
        glyph = glyf[name]
        if hmtx[name][0] == 0 or glyph.numberOfContours == 0 and name != figure_space:
            continue
        points = len(glyph.components) if glyph.isComposite() else len(getattr(glyph, "coordinates", ()))
        deltas = [(0, 0)] * points + [(0, 0), (-TIGHTEN, 0), (0, 0), (0, 0)]  # then the four phantom points
        others = [v for v in gvar.variations.get(name, []) if set(v.axes) != {"opsz"}]
        gvar.variations[name] = others + [TupleVariation({"opsz": (0.0, 1.0, 1.0)}, deltas)]
        count += 1
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {count} glyphs {TIGHTEN} units narrower at opsz 32")


if __name__ == "__main__":
    for path in sorted((ROOT / "fonts" / "ComposeSerif" / "variable").glob("*.ttf")):
        tighten(path)
