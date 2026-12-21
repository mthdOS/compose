#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Keep tabular figures to figures in Compose Sans and Serif.

The base fonts' tnum feature also widens the space, punctuation, currency and math signs to a figure's width, so text
set with font-variant-numeric: tabular-nums gets wide gaps between words and around punctuation. This removes every
tnum substitution except those of the figures and the figure space, then shapes each font to prove it: the build
fails if tnum still changes any other character, or if the figures differ in width. Needs hb-shape.

Rewrites fonts/Compose{Sans,Serif}/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
import json
import subprocess
import sys
import unicodedata
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FIGURES = "0123456789\u2007"  # the figure space is by definition as wide as a figure


def trim(path):
    font = TTFont(path)
    gsub = font["GSUB"].table
    features = gsub.FeatureList.FeatureRecord
    lookups = {i for r in features if r.FeatureTag == "tnum" for i in r.Feature.LookupListIndex}
    shared = {r.FeatureTag for r in features if r.FeatureTag != "tnum" and lookups & set(r.Feature.LookupListIndex)}
    if shared:
        sys.exit(f"{path.name}: tnum shares a lookup with {', '.join(sorted(shared))}; removing from it would change them")
    cmap = font.getBestCmap()
    keep = {cmap[ord(c)] for c in FIGURES if ord(c) in cmap}
    dropped = 0
    for index in sorted(lookups):
        for subtable in gsub.LookupList.Lookup[index].SubTable:
            subtable = getattr(subtable, "ExtSubTable", subtable)
            if not hasattr(subtable, "mapping"):
                sys.exit(f"{path.name}: tnum lookup {index} is not a single substitution")
            for glyph in [g for g in subtable.mapping if g not in keep]:
                del subtable.mapping[glyph]
                dropped += 1
    if dropped:
        woff2 = path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
            "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")
        for target, flavor in ((path, None), (woff2, "woff2")):
            font.flavor = flavor
            font.save(target)
    print(f"{path.relative_to(ROOT)}: {dropped} non-figure tnum substitutions removed")


def shape(path, text, tnum):
    out = subprocess.run(["hb-shape", str(path), f"--features={'+' if tnum else '-'}tnum", "--no-glyph-names",
                          "--output-format=json", f"--text={text}"], capture_output=True, text=True, check=True)
    return [(g["g"], g["ax"], g["dx"]) for g in json.loads(out.stdout)]


def check(path):
    cmap = TTFont(path).getBestCmap()
    others = "".join(chr(c) for c in sorted(cmap)
                     if c >= 32 and chr(c) not in FIGURES and not unicodedata.combining(chr(c)))
    changed = [c for c in others if shape(path, c, True) != shape(path, c, False)]
    if changed:
        sys.exit(f"{path.name}: tnum still changes {len(changed)} non-figures, such as {changed[:8]}")
    widths = {shape(path, c, True)[0][1] for c in FIGURES if ord(c) in cmap}
    if len(widths) != 1:
        sys.exit(f"{path.name}: tabular figures differ in width: {sorted(widths)}")


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            trim(path)
            check(path)
