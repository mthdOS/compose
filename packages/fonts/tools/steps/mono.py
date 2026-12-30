"""Finish Mono's 1, 8 and @ after harmonize, while their final control points are available."""
from fontTools.ttLib import TTFont

from tools.lib.fonts import FILES, save


# Quadratic points of the 8 in contour order, using the on-curve flags from the harmonized outline.
OUTER_BOWL = (
    (75, 262), (124, 313), (171, 361), (229, 378), (184, 394), (150, 435), (115, 478), (115, 540),
    (115, 584), (129, 618), (144, 653), (169, 676), (194, 697), (230, 710), (263, 723), (306, 723),
    (348, 723), (382, 710), (418, 697), (443, 676), (468, 653), (483, 618), (497, 584), (497, 540),
    (497, 510), (487, 483), (478, 456), (462, 435), (443, 411), (422, 397), (403, 384), (383, 378),
    (411, 370), (439, 351), (453, 341), (478, 322), (488, 313), (512, 289), (525, 255),
)
UPPER_COUNTER = (
    (306, 411), (318, 411), (341, 415), (353, 420), (372, 427), (389, 444), (404, 460), (412, 483),
    (421, 505), (421, 532), (421, 585), (390, 618), (357, 653), (306, 653), (253, 653), (222, 618),
    (191, 585), (191, 532), (191, 477), (223, 444), (256, 411),
)
LOWER_COUNTER = (
    (415, 97), (453, 139), (453, 198), (453, 229), (443, 255), (432, 282), (415, 300), (397, 318),
    (369, 331), (341, 341), (306, 341), (271, 341), (244, 331), (215, 318), (197, 300), (179, 281),
    (169, 255), (159, 229), (159, 198), (159, 139), (197, 97),
)


def refine(font):
    glyf = font["glyf"]
    one, eight, at = (glyf[name] for name in ("one", "eight", "at"))
    if (one.endPtsOfContours, eight.endPtsOfContours, at.endPtsOfContours) != ([31], [56, 77, 101], [88, 115]):
        raise ValueError("Mono outlines changed. Check the flag, waist and @ handles before refining.")

    # Keep the flag aligned with the left edge of the foot, with a horizontal tangent at its tip.
    for i, x in enumerate((158, 146, 146, 146, 211, 246, 282)):
        one.coordinates[i] = (x, one.coordinates[i][1])

    # A standalone run must update the stored bearing too. Renderers use it to position the outline.
    one.recalcBounds(glyf)
    font["hmtx"]["one"] = (font["hmtx"]["one"][0], one.xMin)

    # Keep the lower bowl and baseline. Raise the waist 15 units and narrow the top bowl about x = 306.
    for start, points in ((9, OUTER_BOWL), (57, UPPER_COUNTER), (80, LOWER_COUNTER)):
        for i, point in enumerate(points, start):
            eight.coordinates[i] = point

    # Balance the two quadratic handles at the bowl's exit and the lower left of its counter.
    for i, point in {38: (451, 216), 39: (427, 198), 40: (402, 179), 114: (325, 252), 115: (343, 241)}.items():
        at.coordinates[i] = point


def main():
    path = FILES["Mono"]
    font = TTFont(path)
    refine(font)
    save(font, path)
