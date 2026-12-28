# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools>=4.60", "uharfbuzz>=0.50"]
# ///
"""Write public/favicon.svg, the C of "Compose", and src/lib/glyphs.json: the point-by-point outline of "Compose" in Compose Serif, for the drawing on the home page.

Each contour lists its points at every weight in WEIGHTS. The points match from weight to weight, so the page can
draw any weight in between by moving each point along a straight line. Rerun after the Serif changes:
`bun run --cwd apps/docs build:glyphs`.
"""

import json
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

TEXT = "Compose"
WEIGHTS = [100, 400, 950]
OPTICAL_SIZE = 32

root = Path(__file__).resolve().parents[3]
source = root / "packages/fonts/fonts/ComposeSerif/variable/ComposeSerif[opsz,wght].ttf"
target = root / "apps/docs/src/lib/glyphs.json"


def shape(weight: int) -> list[tuple[str, int]]:
    face = hb.Face(hb.Blob.from_file_path(str(source)))
    font = hb.Font(face)
    font.set_variations({"wght": weight, "opsz": OPTICAL_SIZE})
    buffer = hb.Buffer()
    buffer.add_str(TEXT)
    buffer.guess_segment_properties()
    hb.shape(font, buffer)
    placed, pen = [], 0
    for info, position in zip(buffer.glyph_infos, buffer.glyph_positions):
        placed.append((font.glyph_to_string(info.codepoint), pen + position.x_offset))
        pen += position.x_advance
    return [*placed, ("", pen)]


def outlines(weight: int):
    font = instantiateVariableFont(TTFont(source), {"wght": weight, "opsz": OPTICAL_SIZE})
    contours = []
    *glyphs, (_, width) = shape(weight)
    for name, left in glyphs:
        points, ends, flags = font["glyf"][name].getCoordinates(font["glyf"])
        start = 0
        for end in ends:
            span = range(start, end + 1)
            contours.append(([flags[i] & 1 for i in span], [[round(points[i][0] + left), points[i][1]] for i in span]))
            start = end + 1
    return font, width, contours


drawn = [outlines(weight) for weight in WEIGHTS]
regular = drawn[WEIGHTS.index(400)][0]
kinds = [[on for on, _ in contours] for _, _, contours in drawn]
if any(kind != kinds[0] for kind in kinds):
    raise SystemExit("The outlines do not match from weight to weight, so they cannot be interpolated.")

target.write_text(
    json.dumps(
        {
            "weights": WEIGHTS,
            "widths": [width for _, width, _ in drawn],
            "lines": {
                "capital": regular["OS/2"].sCapHeight,
                "x-height": regular["OS/2"].sxHeight,
                "baseline": 0,
                "descender": regular["glyf"]["p"].yMin,
            },
            "contours": [
                {"on": on, "at": [contours[index][1] for _, _, contours in drawn]}
                for index, on in enumerate(kinds[0])
            ],
        },
        separators=(",", ":"),
    )
    + "\n"
)
print(f"{target.relative_to(root)}: {sum(map(len, kinds[0]))} points in {len(kinds[0])} contours")

bold = instantiateVariableFont(TTFont(source), {"wght": 600, "opsz": OPTICAL_SIZE})
pen = SVGPathPen(bold.getGlyphSet())
bold.getGlyphSet()["C"].draw(pen)
bounds = bold["glyf"]["C"]
size = 960
x = round((size - bounds.xMax - bounds.xMin) / 2)
y = round((size + bounds.yMax + bounds.yMin) / 2)
(root / "apps/docs/public/favicon.svg").write_text(
    f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">
  <style>rect {{ fill: oklch(16% 0 0) }} path {{ fill: oklch(97% 0 0) }} @media (prefers-color-scheme: dark) {{ rect {{ fill: oklch(97% 0 0) }} path {{ fill: oklch(16% 0 0) }} }}</style>
  <rect width="{size}" height="{size}" />
  <path transform="translate({x} {y}) scale(1 -1)" d="{pen.getCommands()}" />
</svg>
"""
)
