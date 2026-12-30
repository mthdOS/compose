"""Each check, tried on a letter drawn wrong on purpose. `bun run --cwd packages/fonts test:fonts`

A check that finds nothing looks the same as a font with nothing wrong, so every test here breaks Compose Sans or
Compose Mono in one known way and expects that fault and no other of its kind.
"""
import unittest
from functools import lru_cache

import numpy as np
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

from tools.checks import consistency, curvature, features, figures, files, kerning, legibility, mask, spacing
from tools.lib import dots, soundness
from tools.lib.checks import Scored
from tools.lib.face import compose_face, face_of
from tools.lib.fonts import FILES
from tools.lib.pairs import closest, kern_gap
from tools.score import points
from tools.steps.arrows import LAP


sound = lru_cache(compose_face)


def broken(label, change):
    """A Compose font at Regular after `change` has had its way with it."""
    font = TTFont(sound(label).path)
    change(font)
    return face_of(font, "Broken", {"Sans": "sans", "Mono": "mono"}[label])


def found(check, face, kind):
    return {f.glyph for f in check.faults(face) if f.kind == kind}


def redraw(font, name, contours):
    """Replace a glyph by straight-edged contours, each a list of points."""
    pen = TTGlyphPen(None)
    for ring in contours:
        pen.moveTo(ring[0])
        for point in ring[1:]:
            pen.lineTo(point)
        pen.closePath()
    font["glyf"][name] = pen.glyph()
    settle(font, name)


def settle(font, name):
    """Make the stored side bearing match the outline. Where they differ, a font is drawn at the stored one."""
    font["glyf"][name].recalcBounds(font["glyf"])
    font["hmtx"][name] = (font["hmtx"][name][0], font["glyf"][name].xMin)


def shift(font, name, dx, dy=0, where=lambda x, y: True):
    glyph = font["glyf"][name]
    for i, (x, y) in enumerate(glyph.coordinates):
        if where(x, y):
            glyph.coordinates[i] = (x + dx, y + dy)
    settle(font, name)


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sans = sound("Sans")

    def test_kerning_touch(self):
        def close(font):
            advance, bearing = font["hmtx"]["n"]
            font["hmtx"]["n"] = (advance - 150, bearing)
        self.assertNotIn("nn", found(kerning, self.sans, "touch"))
        self.assertIn("nn", found(kerning, broken("Sans", close), "touch"))

    def test_kerning_gap(self):
        def loosen(font):
            advance, bearing = font["hmtx"]["v"]
            font["hmtx"]["v"] = (advance + 120, bearing)
        self.assertNotIn("vn", found(kerning, self.sans, "gap"))
        self.assertIn("vn", found(kerning, broken("Sans", loosen), "gap"))

    def test_spacing_uneven(self):
        face = broken("Sans", lambda font: shift(font, "h", 30))
        self.assertEqual({"h"}, found(spacing, face, "uneven") - found(spacing, self.sans, "uneven"))

    def test_spacing_cell(self):
        def widen(font):
            font["hmtx"]["a"] = (font["hmtx"]["a"][0] + 10, font["hmtx"]["a"][1])
        self.assertEqual({"a"}, found(spacing, broken("Mono", widen), "cell"))

    def test_mask_accent(self):
        def drop_counter(font):
            redraw(font, font.getBestCmap()[ord("é")], [[(40, 0), (40, 480), (520, 480), (520, 0)]])
        self.assertNotIn("é", found(mask, self.sans, "accent"))
        self.assertIn("é", found(mask, broken("Sans", drop_counter), "accent"))

    def test_mask_mirror(self):
        face = broken("Sans", lambda font: shift(font, "H", 30, where=lambda x, y: x > 400))
        self.assertNotIn("I", found(mask, face, "mirror"))
        lopsided = broken("Sans", lambda font: shift(font, "T", 40, where=lambda x, y: x > 400 and y > 500))
        self.assertIn("T", found(mask, lopsided, "mirror"))

    def test_curvature_kink(self):
        def bend(font):
            glyph = font["glyf"]["o"]
            on = [i for i in range(len(glyph.coordinates)) if glyph.flags[i] & 1]
            x, y = glyph.coordinates[on[0]]
            glyph.coordinates[on[0]] = (x + 9, y + 9)
        self.assertNotIn("o", found(curvature, self.sans, "kink"))
        self.assertIn("o", found(curvature, broken("Sans", bend), "kink"))

    def test_consistency_stem_and_height(self):
        self.assertEqual(set(), found(consistency, self.sans, "stem") | found(consistency, self.sans, "height"))
        box = lambda w, h: [[(90, 0), (90, h), (90 + w, h), (90 + w, 0)]]
        face = broken("Sans", lambda font: redraw(font, "l", box(130, 760)))
        self.assertIn("l", found(consistency, face, "stem"))
        self.assertIn("l", found(consistency, face, "height"))

    def test_figures_width(self):
        def widen(font):
            cmap = font.getBestCmap()
            for name in font.getGlyphOrder():
                if name.startswith(cmap[ord("7")]):
                    font["hmtx"][name] = (font["hmtx"][name][0] + 12, font["hmtx"][name][1])
        self.assertEqual(set(), found(figures, self.sans, "width"))
        self.assertTrue(found(figures, broken("Sans", widen), "width"))

    def test_features_missing(self):
        def drop(font):
            for table in font["cmap"].tables:
                table.cmap.pop(ord("é"), None)
        self.assertEqual({"é"}, found(features, broken("Sans", drop), "missing"))

    def test_mono_bearings(self):
        from tools.steps.mono import refine

        font = TTFont(FILES["Mono"])
        self.assertEqual([], files.bearings(font))
        advance, _ = font["hmtx"]["one"]
        font["hmtx"]["one"] = (advance, 53)
        self.assertEqual(["one"], [fault.glyph for fault in files.bearings(font)])
        refine(font)
        self.assertEqual([], files.bearings(font))

    def test_files(self):
        self.assertEqual([], files.whole("Sans", FILES["Sans"]))


class Geometry(unittest.TestCase):
    square = np.array([(0, 0), (0, 100), (100, 100), (100, 0)], float)

    def test_dots_count_ink(self):
        xs, ys = dots.grid(-20, -20, 120, 120)
        self.assertAlmostEqual(dots.dots([self.square], xs, ys).sum() * dots.DOT ** 2, 10_000, delta=500)

    def test_dots_leave_a_hole_open_but_not_an_overlap(self):
        xs, ys = dots.grid(-20, -20, 120, 120)
        inner = self.square * 0.5 + 25
        self.assertLess(dots.dots([self.square, inner[::-1]], xs, ys).sum(), dots.dots([self.square], xs, ys).sum())
        self.assertEqual(dots.dots([self.square, inner], xs, ys).sum(), dots.dots([self.square], xs, ys).sum())

    def test_rounding_is_not_a_difference(self):
        xs, ys = dots.grid(-20, -20, 140, 120)
        one = dots.dots([self.square], xs, ys)
        self.assertEqual(0, dots.differing(one, dots.dots([self.square + [1, 0]], xs, ys)).sum())
        self.assertGreater(dots.differing(one, dots.dots([self.square + [20, 0]], xs, ys)).sum(), 0)

    def test_crossing(self):
        bow = np.array([(0, 0), (100, 100), (100, 0), (0, 100)], float)
        self.assertFalse(any(True for _ in soundness.crossing(self.square, self.square)))
        self.assertTrue(any(True for _ in soundness.crossing(bow, bow)))

    def test_ink_under_a_serif_is_one_stretch(self):
        overlap = lambda font: redraw(font, "l", [[(0, 0), (0, 700), (80, 700), (80, 0)], [(-40, 0), (-40, 40), (120, 40), (120, 0)]])
        self.assertEqual([(-40.0, 120.0)], broken("Sans", overlap).runs("l", 20))

    def test_gaps(self):
        face = sound("Sans")
        self.assertGreater(kern_gap(face, "nn")[0], kern_gap(face, "oo")[0] * 0.8)
        self.assertLess(closest(face, "n", "n", face.adv("n") - 200), 0)


class Scores(unittest.TestCase):
    def test_points(self):
        others = [1, 2, 3, 4]
        self.assertEqual(100, points(Scored(1, "low"), 1, others))
        self.assertEqual(50, points(Scored(1, "high"), 2, others))
        self.assertEqual(100, points(Scored(1, "near"), 2.5, others))
        self.assertEqual(0, points(Scored(1, "near"), 9, others))
        self.assertEqual(40, points(Scored(1, "share"), 0.4, others))


class BuiltFonts(unittest.TestCase):
    def test_mono_arrows_and_boxes_fill_one_cell(self):
        font = TTFont(FILES["Mono"])
        cmap = font.getBestCmap()
        cell = font["hmtx"][cmap[ord("M")]][0]
        arrows = [*range(0x2190, 0x219A), *range(0x21D0, 0x21D6), *range(0x21B0, 0x21B6), 0x21A9, 0x21AA, 0x21C6,
                  *range(0x2B8C, 0x2B90)]
        for code in [*arrows, *range(0x2500, 0x2580)]:
            with self.subTest(char=chr(code)):
                glyph = cmap[code]
                self.assertEqual(font["hmtx"][glyph][0], cell)
                self.assertGreater(font["glyf"][glyph].numberOfContours, 0)

    def test_mono_figures(self):
        face = sound("Mono")
        for pair in ("08", "8B", "68", "I1", "l1"):
            with self.subTest(pair=pair):
                self.assertGreaterEqual(legibility.apart(face, *pair), legibility.ALIKE)
        one = face.name("1")
        flag = face.runs(one, 540)[0]
        foot = face.runs(one, 40)[0]
        self.assertGreaterEqual(flag[0], foot[0])
        self.assertLess(flag[1] - flag[0], foot[1] - foot[0])

    def test_mono_arrows_clear_box_overhang(self):
        face = sound("Mono")
        for char in "←↑→↓↔↕↖↗↘↙↩↪↰↱↲↳↴↵⇆⇐⇑⇒⇓⇔⇕⮌⮍⮎⮏":
            with self.subTest(char=char):
                glyph = face.name(char)
                left, _, right, _ = face.bounds(glyph)
                self.assertGreater(min(left, face.adv(glyph) - right), LAP)

    def test_mono_returns_have_square_bends(self):
        font = TTFont(FILES["Mono"])
        for char in "↩↪⮌⮍⮎⮏":
            with self.subTest(char=char):
                glyph = font["glyf"][font.getBestCmap()[ord(char)]]
                self.assertEqual(1, glyph.numberOfContours)
                self.assertTrue(all(flag & 1 for flag in glyph.flags))

    def test_mono_arrowheads_leave_space_between_wings_and_shaft(self):
        face = sound("Mono")
        # A slice just inside the wings crosses each wing and the shaft separately.
        for char, x in (("→", 380), ("←", 220)):
            with self.subTest(char=char):
                self.assertEqual(3, len(face.runs(face.name(char), x, vertical=True)))

    def test_accented_capitals_keep_the_plain_letter(self):
        for label in ("Sans", "Serif", "SerifItalic"):
            font = TTFont(FILES[label])
            cmap, glyf = font.getBestCmap(), font["glyf"]
            for char in ("ŔŘ" if label == "Sans" else "ŔŘÅ"):
                with self.subTest(font=label, char=char):
                    plain = "A" if char == "Å" else "R"
                    base, accented = cmap[ord(plain)], cmap[ord(char)]
                    self.assertGreater(glyf[accented].numberOfContours, glyf[base].numberOfContours)
                    self.assertEqual(font["hmtx"][accented][0], font["hmtx"][base][0])

    def test_dot_below_advances(self):
        for label in ("Serif", "SerifItalic"):
            font = TTFont(FILES[label])
            cmap = font.getBestCmap()
            for char, plain in zip("Ạạ", "Aa"):
                with self.subTest(font=label, char=char):
                    name, base = cmap[ord(char)], cmap[ord(plain)]
                    self.assertEqual(font["hmtx"][name][0], font["hmtx"][base][0])
                    def advances(glyph):
                        return {tuple(v.axes.items()): v.coordinates[-3] or (0, 0)
                                for v in font["gvar"].variations[glyph]}
                    self.assertEqual(advances(name), advances(base))

    def test_decoration_metrics(self):
        for label, path in FILES.items():
            with self.subTest(font=label):
                font = TTFont(path)
                hyphen = font["glyf"][font.getBestCmap()[ord("-")]]
                self.assertEqual(font["post"].underlineThickness, hyphen.yMax - hyphen.yMin)
                self.assertEqual(font["OS/2"].yStrikeoutSize, font["post"].underlineThickness)
                if "fvar" in font:
                    tags = {r.ValueTag for r in font["MVAR"].table.ValueRecord}
                    self.assertTrue({"unds", "undo", "strs", "stro"} <= tags)


if __name__ == "__main__":
    unittest.main()
