#!/usr/bin/env python3
"""Convert every TTF under fonts/ to WOFF2 in the matching fonts/woff2/ subdir."""
from pathlib import Path
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parent.parent / "fonts"
for ttf in sorted(root.glob("*/*.ttf")):
    out = root / "woff2" / ttf.parent.name / (ttf.stem + ".woff2")
    out.parent.mkdir(parents=True, exist_ok=True)
    font = TTFont(ttf)
    font.flavor = "woff2"
    font.save(out)
    print(f"{ttf.relative_to(root)} -> {out.relative_to(root)}")
