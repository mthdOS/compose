#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Make every glyph's stored left side bearing equal to where its outline really starts.

Every pass before this one moves outlines (serif room, softened corners, fairing) and leaves the font's hmtx table
as it was. Renderers slide each outline so its left edge sits at the stored bearing, so a stale value shifts the
letter by the difference (up to 15 units) and the spacing the passes set up is not what readers see. This pass
rewrites the bearing of every glyph from its outline. Advances are not touched. Run last (bun run build does it).
The variable masters need nothing: their left-side phantom point has no delta, which already means "bearing equals
outline start" at every weight.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent


def fit(path):
    font = TTFont(path)
    glyf, hmtx = font["glyf"], font["hmtx"]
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
    woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
    if "fvar" not in font:
        woff2 = path.parent.parent / "webfonts" / "ComposeMono-Variable.woff2"
    for target, flavor in ((path, None), (woff2, "woff2")):
        font.flavor = flavor
        font.save(target)
    print(f"{path.relative_to(ROOT)}: {moved} bearings fixed")


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            fit(path)
