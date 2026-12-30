"""Make every glyph's stored left side bearing equal to where its outline really starts.

Every pass before this one moves outlines (serif room, softened corners, fairing) and leaves the font's hmtx table
as it was. Renderers slide each outline so its left edge sits at the stored bearing, so a stale value shifts the
letter by the difference (up to 15 units) and the spacing the passes set up is not what readers see. This pass
rewrites the bearing of every glyph from its outline. Advances are not touched. Run last (bun run build does it).
The variable masters need nothing: their left-side phantom point has no delta, which already means "bearing equals
outline start" at every weight.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
import unicodedata
from collections import Counter

from fontTools.ttLib import TTFont

from tools.lib.fonts import ROOT, each, font_paths, save



def centre_marks(font):
    """Give Mono's spacing accents the cell's width, with the outline centred in it. Only a static font needs this.

    The base draws the spacing accents (` ¨ ¯ ´ ¸ ˆ ˇ ˘ ˙ ˚ ˛ ˜ ˝) as combining marks: zero advance, outline left of the
    origin. Typed on their own, a backtick then overlaps the letter before it and pulls the rest of the line out of
    its column. The combining marks keep their zero width. This runs after accents.py, which builds Ç, Ą and the rest
    from these outlines where they started."""
    glyf, hmtx = font["glyf"], font["hmtx"]
    cell = Counter(advance for advance, _ in hmtx.metrics.values() if advance).most_common(1)[0][0]
    moved = 0
    for code, name in font.getBestCmap().items():
        if hmtx[name][0] or unicodedata.category(chr(code)).startswith("M") or glyf[name].numberOfContours <= 0:
            continue
        glyph = glyf[name]
        glyph.recalcBounds(glyf)
        glyph.coordinates.translate((round((cell - (glyph.xMax - glyph.xMin)) / 2 - glyph.xMin), 0))
        hmtx[name] = (cell, hmtx[name][1])
        moved += 1
    return moved


def fit(path):
    font = TTFont(path)
    glyf, hmtx = font["glyf"], font["hmtx"]
    centred = 0 if "fvar" in font else centre_marks(font)
    moved = 0
    for name in font.getGlyphOrder():
        glyph = glyf[name]
        if glyph.numberOfContours == 0:
            continue
        glyph.recalcBounds(glyf)
        advance, lsb = hmtx[name]
        if lsb != glyph.xMin:
            hmtx[name] = (advance, glyph.xMin)
            moved += 1
    save(font, path)
    print(f"{path.relative_to(ROOT)}: {moved} bearings fixed" + (f", {centred} spacing accents centred" if centred else ""))


def main():
    each(fit, font_paths())


if __name__ == "__main__":
    main()
