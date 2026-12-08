#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fontmake==3.12.2", "fonttools==4.69.1", "glyphslib==6.17.2", "ufo2ft==3.11.0", "ufolib2==0.19.1", "brotli==1.2.1"]
# ///
"""Build Compose Sans, Serif and Mono from sources/, applying sources/design.toml.

Writes fonts/<Family>/variable/*.ttf and fonts/<Family>/webfonts/*.woff2.
Intermediates, and the --try comparison fonts, go to build/.
"""
import math
import shutil
import subprocess
import sys
import tomllib
import unicodedata
from pathlib import Path

import glyphsLib
from fontTools.otlLib.builder import buildStatTable
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.ttLib.tables._f_v_a_r import NamedInstance

from quirks import apply_quirks
from serifs import add_contrast, add_serifs

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "sources", ROOT / "build"
CFG = tomllib.loads((SRC / "design.toml").read_text())
REPO = "https://github.com/mthdOS/glide"
WEIGHTS = {100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium",
           600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black"}


def reshape_segment(p0, c1, c2, p3, k):
    """Scale both handles of a bowl-like cubic (one turning roughly 90 degrees) by k."""
    ax, ay = c1.position.x - p0.position.x, c1.position.y - p0.position.y
    bx, by = c2.position.x - p3.position.x, c2.position.y - p3.position.y
    la, lb = math.hypot(ax, ay), math.hypot(bx, by)
    cross = ax * by - ay * bx
    if not la or not lb or abs(cross) / (la * lb) < 0.85:
        return
    # s, t: where the two handle lines meet, in multiples of the current handle length.
    dx, dy = p3.position.x - p0.position.x, p3.position.y - p0.position.y
    s, t = (dx * by - dy * bx) / cross, (dx * ay - dy * ax) / cross
    if s <= 0 or t <= 0:
        return
    for node, origin, vx, vy, reach in ((c1, p0, ax, ay, s), (c2, p3, bx, by, t)):
        f = min(k, max(1.0, 0.92 * reach))  # never push a handle past the corner
        node.position.x, node.position.y = origin.position.x + vx * f, origin.position.y + vy * f


def apply_curve(font, k):
    if k == 1:
        return
    if not 0.92 <= k <= 1.12:
        sys.exit("design.toml: curve must be between 0.92 and 1.12")
    by_name = {g.name: g for g in font.glyphs}
    for glyph in font.glyphs:
        base = by_name.get(glyph.name.split(".")[0], glyph)
        if not base.unicodes or unicodedata.category(chr(int(base.unicodes[0], 16)))[:2] not in (
                "Lu", "Ll", "Lt", "Lo", "Nd"):
            continue
        for layer in glyph.layers:
            for path in layer.paths:
                n = path.nodes
                for i, node in enumerate(n):
                    if node.type == "curve" and n[i - 1].type == n[i - 2].type == "offcurve":
                        reshape_segment(n[i - 3], n[i - 2], n[i - 1], node, k)


def compile_variable(kind, style, quirks=(), serif=False):
    font = glyphsLib.load(SRC / kind / f"{style}.glyphspackage")
    if serif:
        add_contrast(font)
    apply_quirks(font, [q for q in quirks if not (serif and q == "flick-x")])  # the serif has its own x
    if serif:
        add_serifs(font)
    apply_curve(font, CFG["curve"])
    work = OUT / "work"
    work.mkdir(parents=True, exist_ok=True)
    glyphs, ttf = work / f"{kind}-{style}.glyphs", work / f"{kind}-{style}.ttf"
    font.save(glyphs)
    if (SRC / kind / "features").is_dir():  # fontmake resolves include() next to the source
        shutil.copytree(SRC / kind / "features", work / "features", dirs_exist_ok=True)
    subprocess.run([sys.executable, "-m", "fontmake", "-g", glyphs, "-o", "variable", "--output-path", ttf,
                    "--master-dir", "{tmp}", "--flatten-components", "--verbose", "ERROR"], check=True)
    return TTFont(ttf)


def freeze_features(font, tags):
    """Make single-substitution features the default by remapping characters."""
    gsub, swaps = font["GSUB"].table, {}
    for tag in tags:
        records = [r for r in gsub.FeatureList.FeatureRecord if r.FeatureTag == tag]
        if not records:
            sys.exit(f"design.toml: no feature {tag!r} in the sans")
        for i in {i for r in records for i in r.Feature.LookupListIndex}:
            for sub in gsub.LookupList.Lookup[i].SubTable:
                swaps.update(getattr(getattr(sub, "ExtSubTable", sub), "mapping", {}))
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap = {c: swaps.get(g, g) for c, g in table.cmap.items()}


def set_names(font, family, italic, credit):
    name, ps = font["name"], family.replace(" ", "")
    style, ps_style = ("Italic", "-Italic") if italic else ("Regular", "-Regular")
    for nid in (7, 16, 17, 21, 22, 25):
        name.removeNames(nameID=nid)
    upstream = name.getDebugName(0)
    values = {0: f"{upstream}. Modifications copyright 2026 Kyomi ({REPO})", 1: family, 2: style,
              3: f"{CFG['version']};{ps}{ps_style}", 4: f"{family} {style}", 5: f"Version {CFG['version']}",
              6: ps + ps_style, 8: "Kyomi", 10: credit, 11: REPO, 25: ps + ("Italic" if italic else "")}
    for nid, value in values.items():
        name.setName(value, nid, 3, 1, 0x409)
    font["head"].fontRevision = float(CFG["version"])
    font["OS/2"].achVendID = "NONE"

    fvar = font["fvar"]
    fvar.instances = []
    for wght, label in WEIGHTS.items():
        inst = NamedInstance()
        full = label if not italic else "Italic" if wght == 400 else f"{label} Italic"
        inst.subfamilyNameID = name.addMultilingualName({"en": full}, ttFont=font, mac=False)
        inst.coordinates = {a.axisTag: a.defaultValue for a in fvar.axes} | {"wght": wght}
        fvar.instances.append(inst)

    weights = [dict(value=w, name=n, **({"flags": 2, "linkedValue": 700} if w == 400 else {}))
               for w, n in WEIGHTS.items()]
    axes = [dict(tag="wght", name="Weight", values=weights),
            dict(tag="ital", name="Italic", values=[dict(value=1, name="Italic") if italic else
                                                    dict(value=0, name="Roman", flags=2, linkedValue=1)])]
    if any(a.axisTag == "opsz" for a in fvar.axes):
        axes.insert(0, dict(tag="opsz", name="Optical Size", values=[
            dict(value=14, name="Text", flags=2), dict(value=32, name="Display")]))
    buildStatTable(font, axes, elidedFallbackName=2, macNames=False)
    name.removeUnusedNames(font)


def match_sans(font, sans):
    """Scale the mono to the sans's apparent size, units and line height."""
    font["head"].unitsPerEm = round(font["head"].unitsPerEm / CFG["mono_scale"])
    scale_upem(font, sans["head"].unitsPerEm)
    for tag, fields in {"hhea": ("ascent", "descent", "lineGap"),
                        "OS/2": ("sTypoAscender", "sTypoDescender", "sTypoLineGap",
                                 "usWinAscent", "usWinDescent")}.items():
        for field in fields:
            setattr(font[tag], field, getattr(sans[tag], field))


def save(font, ttf, woff2):
    for path, flavor in ((ttf, None), (woff2, "woff2")):
        path.parent.mkdir(parents=True, exist_ok=True)
        font.flavor = flavor
        font.save(path)
        print(path.relative_to(ROOT))


def release(font, family, italic):
    """Save a finished family under fonts/, named as Google Fonts names variable files."""
    ps, folder = family.replace(" ", ""), ROOT / "fonts" / family.replace(" ", "")
    axes = ",".join(sorted((a.axisTag for a in font["fvar"].axes), key=lambda t: (t.isupper(), t)))
    save(font, folder / "variable" / f"{ps}{'-Italic' if italic else ''}[{axes}].ttf",
         folder / "webfonts" / f"{ps}-Variable{'Italic' if italic else ''}.woff2")


def family_name(kind):
    return f"{CFG['family']} {kind}"


def build_sans(style, quirks, serif=False):
    sans = compile_variable("sans", style, quirks, serif)
    freeze_features(sans, CFG["sans_defaults"])
    set_names(sans, family_name("Serif" if serif else "Sans"), style == "Italic",
              "Modified version of Inter by Rasmus Andersson.")
    return sans


def try_ideas():
    """Build the sans once per idea, for comparing on the proof page."""
    (OUT / "try").mkdir(parents=True, exist_ok=True)
    main_ideas = ["lift-off", "long-landing"]
    for name, quirks in {**{i: [i] for i in main_ideas}, "both": main_ideas}.items():
        for style in ("Roman", "Italic"):
            stem = OUT / "try" / f"{name}{'-Italic' if style == 'Italic' else ''}"
            save(build_sans(style, quirks), stem.with_suffix(".ttf"), stem.with_suffix(".woff2"))


def main():
    if "--try" in sys.argv:
        return try_ideas()
    for style in ("Roman", "Italic"):
        italic = style == "Italic"
        sans = build_sans(style, CFG["quirks"])
        mono = compile_variable("mono", style, CFG["quirks"])
        match_sans(mono, sans)
        set_names(mono, family_name("Mono"), italic, "Modified version of Geist Mono by Vercel and Basement Studio.")
        release(mono, family_name("Mono"), italic)
        release(sans, family_name("Sans"), italic)
        release(build_sans(style, CFG["quirks"], serif=True), family_name("Serif"), italic)


if __name__ == "__main__":
    main()
