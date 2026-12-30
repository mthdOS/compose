"""Measure how well-spaced fonts space each pair, for kern.py to aim at and tools/lib/pairs.py to score against.

Each reference font in tools/lib/pairs.py's list gives every pair's optical gap as a ratio of its own base gap (pairs_lib.kern_base:
the mean of n-n and o-o, or of H-H and O-O when a capital is involved). A single target for every pair (the n-n gap)
is wrong: open shapes such as r and y, and punctuation after v, w and y, measure wider than that in every good font,
and closing them up to it crowds them. Three files hold the medians over the serif and over the sans references:

  sources/kern-targets.json   what tools/lib/pairs.py scores against, from the romans.
  sources/kern-pairs.json     what kern.py aims at, from the romans for the romans and from the references' own italics
                              for the italics, whose letters differ (no feet, a one-storey a) and sit closer or wider.
                              Here a letter that opens its mouth to the next one (c e s z ...) is measured with the
                              mouth closed (kern.optical): it would measure wider the more it opens.
  sources/kern-closest.json   each pair's closest approach (kern.closest: across a row or on a slant), as a ratio of the
                              reference's own n-n or H-H closest approach, for the same four. kern.py keeps each pair it
                              corrects near that, so an arm cannot run under the next letter's terminal while the
                              optical gap still reads fine.

Needs the reference fonts that ship with macOS. Run it again only when that list changes; the files are committed.
"""
import json

import numpy as np
from fontTools.ttLib import TTCollection, TTFont

from tools.lib.fonts import ROOT
from tools.lib.face import face_of
from tools.lib.references import REFERENCES, FOLDERS, open_reference
from tools.lib import pairs as pairs_lib
from tools.steps import kern
from fontTools.varLib.instancer import instantiateVariableFont


# the italics that are a file of their own; the rest are in the roman's collection. Tahoma has none
ITALICS = {"Georgia": "Georgia Italic.ttf", "Times New Roman": "Times New Roman Italic.ttf", "SF Pro": "SFNSItalic.ttf",
           "Verdana": "Verdana Italic.ttf", "Trebuchet MS": "Trebuchet MS Italic.ttf"}
NO_ITALIC = {"Tahoma"}


def find_italic(files, family):
    for folder in FOLDERS:
        path = folder / ITALICS.get(family, files[0])
        if not path.exists():
            continue
        if family in ITALICS:
            return TTFont(path)
        for font in TTCollection(path).fonts:
            if font["name"].getDebugName(1) == family and font["name"].getDebugName(2) in ("Italic", "Oblique", "Book Oblique"):
                return font
    return None


def ratios(face, italic):
    """({pair: optical gap, mouths closed}, {pair: closest approach}), each over the font's own n-n (lowercase pairs) or
    H-H (the rest), kerning included."""
    pairs = [(a, b) for a, b in kern.pair_list() if face.name(a) and face.name(b)]
    adv = kern.shaped_advances(face, sorted({c for p in pairs for c in p}))
    near = lambda a, b: kern.closest(face, face.name(a), face.name(b), adv[(a, b)])
    base = {True: near("n", "n"), False: near("H", "H")}
    small = lambda a, b: a.islower() and b.islower()
    gaps = {a + b: max(0.02, kern.optical(face, face.name(a), face.name(b), adv[(a, b)],
                                          kern.height(face, a, b), kern.mouths(a, b, italic))[0])
            / pairs_lib.kern_base(face, small(a, b)) for a, b in pairs}
    return gaps, {a + b: near(a, b) / base[small(a, b)] for a, b in pairs}


def write(path, tables):
    medians = {cls: {p: round(float(np.median(v)), 3) for p, v in table.items() if v} for cls, table in tables.items()}
    path.write_text(json.dumps(medians, indent=1, sort_keys=True) + "\n")
    print(f"{path.relative_to(ROOT)}: {sum(map(len, medians.values()))} values")


def main():
    pairs = set(kern.pair_list()) | set(pairs_lib.KERN)
    scored = {"serif": {}, "sans": {}}
    gaps, close = ({k: {} for k in ("serif", "serif-italic", "sans", "sans-italic")} for _ in range(2))
    for family, cls, file in [(f, c, p) for c in ("sans", "serif") for f, p in REFERENCES[c].items()]:  # monospaced fonts do not kern
        for italic in (False,) if family in NO_ITALIC else (False, True):
            font = find_italic([file], family) if italic else open_reference(family, file)
            label = family + (" Italic" if italic else "")
            if font is None:
                raise SystemExit(f"{label} is not installed: the targets need every reference font")
            if "fvar" in font:
                font = instantiateVariableFont(font, {a.axisTag: 400 if a.axisTag == "wght" else a.defaultValue for a in font["fvar"].axes})
            face = face_of(font, label, cls)
            face.xh, face.cap = face.ymax("x"), face.ymax("H")
            for table, found in zip((gaps, close), ratios(face, italic)):
                for p, r in found.items():
                    table[cls + ("-italic" if italic else "")].setdefault(p, []).append(r)
            if not italic:
                for p, r in pairs_lib.pair_ratios(face, pairs).items():
                    scored[cls].setdefault(p, []).append(r)
            print(label)
    write(pairs_lib.TARGETS, scored)
    write(kern.PAIRS, gaps)
    write(kern.CLOSEST, close)


if __name__ == "__main__":
    main()
