#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "numpy"]
# ///
"""Measure how well-spaced fonts space each pair, for kern.py to aim at and audit.py to score against.

For every pair kern.py corrects, each reference font in audit.py's list gives the pair's optical gap as a ratio of
its own base gap (audit.kern_base: the mean of n-n and o-o, or of H-H and O-O when a capital is involved). The
median over the serif references and over the sans references is written to sources/kern-targets.json. A single
target for every pair (the n-n gap) is wrong: open shapes such as c, e, r and y, and punctuation after v, w and y,
measure wider than that in every good font, and closing them up to it crowds them.

It also measures each pair's closest approach (kern.closest: across a row or on a slant), as a ratio of the
reference's own n-n or H-H closest approach, and writes the medians to sources/kern-closest.json. kern.py keeps each
pair it corrects near that, so an arm cannot run under the next letter's terminal while the optical gap still reads
fine.

Needs the reference fonts that ship with macOS. Run it again only when that list changes; the files are committed.
"""
import importlib.util
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("audit", ROOT / "scripts" / "audit.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
spec = importlib.util.spec_from_file_location("kern", ROOT / "scripts" / "kern.py")
kern = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kern)


def closest_ratios(face):
    """{pair: closest approach over the font's own n-n (lowercase pairs) or H-H (the rest)}, kerning included."""
    pairs = kern.pair_list()
    chars = sorted({c for p in pairs for c in p if face.name(c)})
    adv = kern.shaped_advances(face, chars)
    near = lambda a, b: kern.closest(face, face.name(a), face.name(b), adv[(a, b)])
    base = {"lc": near("n", "n"), "uc": near("H", "H")}
    return {a + b: near(a, b) / base["lc" if a.islower() and b.islower() else "uc"]
            for a, b in pairs if a in chars and b in chars}


def main():
    pairs = set(kern.pair_list()) | set(audit.KERN)
    ratios = {"serif": {p: [] for p in pairs}, "sans": {p: [] for p in pairs}}
    close = {"serif": {p: [] for p in kern.pair_list()}, "sans": {p: [] for p in kern.pair_list()}}
    for family, cls, files in (r for r in audit.REFERENCES if r[1] != "mono"):  # monospaced fonts do not kern
        font = audit.find_font(files, family)
        if font is None:
            raise SystemExit(f"{family} is not installed: the targets need every reference font")
        face = audit.Face(family, cls, audit.static_instance(font, 400, family))
        face.xh, face.cap = face.ymax("x"), face.ymax("H")
        for p, r in audit.pair_ratios(face, pairs).items():
            ratios[cls][p].append(r)
        for p, r in closest_ratios(face).items():
            close[cls][p].append(r)
        print(family)
    out = {cls: {p: round(float(np.median(v)), 3) for p, v in table.items() if v} for cls, table in ratios.items()}
    audit.TARGETS.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")
    out = {cls: {p: round(float(np.median(v)), 3) for p, v in table.items() if v} for cls, table in close.items()}
    kern.CLOSEST.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")
    print(f"{audit.TARGETS.relative_to(ROOT)}: {len(pairs)} pairs")


if __name__ == "__main__":
    main()
