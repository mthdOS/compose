"""Space Compose Serif tighter at its display optical size.

At opsz 32 every glyph with ink is TIGHTEN units narrower than at opsz 14, and sizes between interpolate. Browsers
set opsz to the CSS font size (font-optical-sizing: auto), so large headings need no negative letter-spacing. Only
advances change: outlines, left sidebearings and mark anchors are the same at every size. Spaces keep their width,
except the figure space, which stays as wide as the figures.

Run before kern.py (bun run build does), which gives back room to pairs this spacing brings too close. Rewrites
fonts/ComposeSerif/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import USE_MY_METRICS
from fontTools.ttLib.tables.TupleVariation import TupleVariation

from tools.lib.fonts import ROOT, each, font_paths, save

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
        # Static instances use hmtx even where a variable renderer honours USE_MY_METRICS.
        # Keep the composite's advances in sync with the redrawn base (notably Ạ and ạ).
        if glyph.isComposite() and glyph.components[0].flags & USE_MY_METRICS:
            base = glyph.components[0].glyphName
            hmtx[name] = (hmtx[base][0], hmtx[name][1])
            for variation in gvar.variations.get(name, []):
                if "wght" in variation.axes:
                    match = next((v for v in gvar.variations.get(base, []) if v.axes == variation.axes), None)
                    if match:
                        variation.coordinates[-3] = match.coordinates[-3] or (0, 0)
        points = len(glyph.components) if glyph.isComposite() else len(getattr(glyph, "coordinates", ()))
        deltas = [(0, 0)] * points + [(0, 0), (-TIGHTEN, 0), (0, 0), (0, 0)]  # then the four phantom points
        others = [v for v in gvar.variations.get(name, []) if set(v.axes) != {"opsz"}]
        gvar.variations[name] = others + [TupleVariation({"opsz": (0.0, 1.0, 1.0)}, deltas)]
        count += 1
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {count} glyphs {TIGHTEN} units narrower at opsz 32")


def main():
    each(tighten, font_paths("ComposeSerif"))


if __name__ == "__main__":
    main()
