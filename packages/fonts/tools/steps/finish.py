"""Finish the italic terminals and restore missing kerning classes before measuring pairs."""
from copy import deepcopy

import numpy as np
from fontTools.ttLib import TTFont

from tools.lib.fonts import each, font_paths, save
from tools.lib.soundness import faults


def terminals(font, serif):
    """Repair short curves that fold between masters. All coordinates are relative to the drawn masters."""
    names = {"paragraph": 40}
    if serif:
        names.update({"two.ss08": 53, "two.tf.ss08": 53, "ampersand.ss04": 73})
        names.update(dict.fromkeys(("five.numr", "five.dnom", "five.numr.ss08", "uni2075", "uni2085"), 58))
    for name, count in names.items():
        glyph = font["glyf"][name]
        if glyph.endPtsOfContours != [count - 1]:
            raise ValueError(f"{name}: the outline changed, check its terminal again")
        weights = {v.axes["wght"][1]: v for v in font["gvar"].variations[name] if "wght" in v.axes}
        regular = np.array(glyph.coordinates, dtype=int)
        thin, black = [regular + np.array(weights[w].coordinates[:-4], dtype=int) for w in (-1, 1)]
        if count == 58:
            # The small 5's shoulder must turn into the bowl, clear of the descending diagonal.
            regular[1] = regular[0] + (7, 4)
        elif count == 40:
            black[28] = np.rint((black[27] + black[29]) / 2)
        else:
            # The alternate 2 and & both double back at Regular. Interpolate only that bend.
            bend = slice(14, 22) if count == 53 else slice(46, 50)
            regular[bend] = np.rint((thin[bend] * 550 + black[bend] * 300) / 850)
            if count == 73:
                black[51] = np.rint((black[50] + black[52]) / 2)
        on = np.array(glyph.flags) & 1
        shapes = [[(coords.astype(float), on.astype(bool))] for coords in (thin, regular, black)]
        if faults(shapes, [(0, 1), (1, 2)]):
            raise ValueError(f"{name}: check the italic terminal between weights")
        for i, point in enumerate(regular.tolist()):
            glyph.coordinates[i] = tuple(point)
        for w, master in ((-1, thin), (1, black)):
            weights[w].coordinates[:-4] = list(map(tuple, (master - regular).tolist()))


def base_pairs(font):
    """The source omitted A and a with dot below from its kerning. Copy the plain letter's exceptions and classes."""
    gpos, cmap = font["GPOS"].table, font.getBestCmap()
    order = font.getReverseGlyphMap()
    aliases = {cmap[ord(c)]: cmap[ord(b)] for c, b in zip("Ạạ", "Aa")}
    indices = {i for r in gpos.FeatureList.FeatureRecord if r.FeatureTag == "kern" for i in r.Feature.LookupListIndex}
    for i in indices:
        lookup = gpos.LookupList.Lookup[i]
        if lookup.LookupType != 2:
            continue
        for table in lookup.SubTable:
            glyphs = table.Coverage.glyphs
            missing = {a: b for a, b in aliases.items() if a not in glyphs and b in glyphs}
            if not missing:
                continue
            if table.Format == 2:
                for classes in (table.ClassDef1.classDefs, table.ClassDef2.classDefs):
                    for a, b in missing.items():
                        if b in classes:
                            classes.setdefault(a, classes[b])
                glyphs.extend(missing)
                glyphs.sort(key=order.get)
            else:
                rows = dict(zip(glyphs, table.PairSet, strict=True))
                for a, b in missing.items():
                    rows[a] = deepcopy(rows[b])
                for row in rows.values():
                    records = {r.SecondGlyph: r for r in row.PairValueRecord}
                    for a, b in missing.items():
                        if b in records and a not in records:
                            record = deepcopy(records[b])
                            record.SecondGlyph = a
                            row.PairValueRecord.append(record)
                    row.PairValueRecord.sort(key=lambda r: order[r.SecondGlyph])
                    row.PairValueCount = len(row.PairValueRecord)
                glyphs[:] = sorted(rows, key=order.get)
                table.PairSet = [rows[g] for g in glyphs]
                table.PairSetCount = len(glyphs)


def serif_joins(font, italic):
    """Keep the curved flag flush against the stem, including the accented forms.
    Move the control in the default outline so the same shift reaches every master.
    """
    if italic:
        groups = [("xẋ", 1)]
    else:
        groups = [("nñńņň", 3), ("ŉ", 4), ("ŋ", 3), ("p", 2), ("rŕŗř", 3)]
    for letters, contour in groups:
        for letter in letters:
            glyph_name = font.getBestCmap()[ord(letter)]
            glyph = font["glyf"][glyph_name]
            ends = glyph.endPtsOfContours
            control = ends[contour] - 2
            if ends[contour] - ends[contour - 1] != 12 or glyph.flags[control] & 1:
                raise ValueError(f"{letter}: check the flag's join after the outline change")
            points = glyph.coordinates
            if italic:
                # The last handle meets the top horizontally. Put the preceding on-curve
                # point midway between its handles to keep the tangent continuous at every weight.
                base = np.array(points, dtype=int)
                def align(coords):
                    coords[60, 0] = coords[28, 0] + 7
                    coords[59] = coords[60] - (14, 0)
                    coords[58] = np.rint((coords[57] + coords[59]) / 2)

                regular = base.copy()
                align(regular)
                for variation in font["gvar"].variations[glyph_name]:
                    if "wght" in variation.axes:
                        master = base + np.array(variation.coordinates[:-4], dtype=int)
                        align(master)
                        variation.coordinates[58:61] = list(map(tuple, (master - regular)[58:61].tolist()))
                for i in range(58, 61):
                    points[i] = tuple(regular[i].tolist())
            else:
                x, y = points[control + 1]
                points[control] = (x - 16, y)


def finish(path):
    font = TTFont(path)
    if "Italic" in path.name:
        terminals(font, "Serif" in path.name)
    if "Serif" in path.name:
        serif_joins(font, "Italic" in path.name)
    base_pairs(font)
    save(font, path)


def main():
    each(finish, font_paths("ComposeSans", "ComposeSerif"))
