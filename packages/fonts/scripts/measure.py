#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1"]
# ///
"""Measure the Compose fonts against reading typefaces installed on this Mac.

Writes proof/metrics.json for proof/metrics.html. Reference fonts are only read to take measurements;
none of their outlines are copied or shipped.
"""
import json
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.ttLib import TTCollection, TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SYS = Path("/System/Library/Fonts")
FONTS = [
    ("Compose Sans", "compose", ROOT / "fonts/ComposeSans/variable/ComposeSans[opsz,wght].ttf", None),
    ("Compose Serif", "compose", ROOT / "fonts/ComposeSerif/variable/ComposeSerif[opsz,wght].ttf", None),
    ("Charter", "serif", SYS / "Supplemental/Charter.ttc", "Charter"),
    ("Georgia", "serif", SYS / "Supplemental/Georgia.ttf", None),
    ("Iowan Old Style", "serif", SYS / "Supplemental/Iowan Old Style.ttc", "Iowan Old Style"),
    ("Seravek", "sans", SYS / "Supplemental/Seravek.ttc", "Seravek"),
    ("Gill Sans", "sans", SYS / "Supplemental/GillSans.ttc", "Gill Sans"),
    ("Verdana", "sans", SYS / "Supplemental/Verdana.ttf", None),
    ("SF Pro", "sans", SYS / "SFNS.ttf", None),
]


def load(path, family):
    if path.suffix == ".ttc":
        for font in TTCollection(path).fonts:
            name = font["name"]
            if name.getDebugName(1) == family and name.getDebugName(2) in ("Regular", "Roman", "Book"):
                return font
        raise SystemExit(f"no regular {family} in {path}")
    font = TTFont(path)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": 400}, inplace=False)
    return font


def runs(inside, start, stop, step=2):
    """Lengths of the stretches along a line that are inside the outline."""
    out, begin = [], None
    for t in range(start, stop, step):
        if inside(t):
            begin = t if begin is None else begin
        elif begin is not None:
            out.append(t - begin)
            begin = None
    if begin is not None:
        out.append(stop - begin)
    return out


def measure(font):
    gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm

    def bounds(ch):
        pen = BoundsPen(gs)
        gs[cmap[ord(ch)]].draw(pen)
        return pen.bounds

    def inside_at(ch, x, y):
        pen = PointInsidePen(gs, (x, y))
        gs[cmap[ord(ch)]].draw(pen)
        return pen.getResult()

    xh, cap = bounds("x")[3], bounds("H")[3]
    ox0, oy0, ox1, oy1 = bounds("o")
    mid_y, mid_x = (oy0 + oy1) / 2, (ox0 + ox1) / 2
    side = max(runs(lambda x: inside_at("o", x, mid_y), int(ox0), int(mid_x)))
    top = max(runs(lambda y: inside_at("o", mid_x, y), int(mid_y), int(oy1) + 2))
    lx0, _, lx1, _ = bounds("l")
    stem = max(runs(lambda x: inside_at("l", x, xh / 2), int(lx0) - 2, int(lx1) + 2))
    hx0, _, hx1, _ = bounds("H")
    bar = max(runs(lambda y: inside_at("H", (hx0 + hx1) / 2, y), 0, int(cap) + 2))
    advances = [font["hmtx"][cmap[ord(c)]][0] for c in "abcdefghijklmnopqrstuvwxyz"]
    return {
        "xHeight": round(xh / upm, 3),
        "capHeight": round(cap / upm, 3),
        "xToCap": round(xh / cap, 3),
        "stem": round(stem / upm, 3),
        "roundContrast": round(side / top, 2),
        "stemToBar": round(stem / bar, 2),
        "avgLowercaseAdvance": round(sum(advances) / len(advances) / upm, 3),
    }


rows = []
for name, kind, path, family in FONTS:
    rows.append({"name": name, "kind": kind, **measure(load(path, family))})
    print(rows[-1])
(ROOT / "proof" / "metrics.json").write_text(json.dumps(rows, indent=2) + "\n")
