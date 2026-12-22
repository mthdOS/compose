#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Mark every glyph that is drawn from overlapping pieces, so every renderer fills the overlaps.

Compose Serif builds a letter from a stem, a flag serif and foot serifs laid over one another, and the other
families overlap pieces too (a slash over an O, an arm over a stem). The outlines are not merged, because the pieces
must keep the same points at every weight for the variable font to interpolate. A rasteriser that fills each contour
on its own, as Apple's does for variable fonts unless told otherwise, then shows a seam or a hole wherever two pieces
overlap. TrueType has two flags for this: OVERLAP_SIMPLE on the first point of a simple glyph, and OVERLAP_COMPOUND
on the first component of a composite glyph. This pass sets them on every glyph with more than one contour or
component. A glyph that does not overlap is not harmed by it.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import OVERLAP_COMPOUND, flagOverlapSimple

ROOT = Path(__file__).resolve().parent.parent


def webfont(path):
    if "fvar" not in TTFont(path, lazy=True):
        return path.parent.parent / "webfonts" / "ComposeMono-Variable.woff2"
    return path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")


def mark(path):
    font = TTFont(path)
    glyf = font["glyf"]
    marked = 0
    for name in font.getGlyphOrder():
        glyph = glyf[name]
        if glyph.isComposite():
            if len(glyph.components) > 1 and not glyph.components[0].flags & OVERLAP_COMPOUND:
                glyph.components[0].flags |= OVERLAP_COMPOUND
                marked += 1
        elif glyph.numberOfContours > 1 and not glyph.flags[0] & flagOverlapSimple:
            glyph.flags[0] |= flagOverlapSimple
            marked += 1
    for target, flavor in ((path, None), (webfont(path), "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {marked} glyphs marked as overlapping")


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            mark(path)
