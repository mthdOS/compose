"""Files: do the font files agree with each other and carry what apps read before they draw a letter?

  webfont   The WOFF2 does not hold the same tables as the TTF beside it.
  bearing   A stored Mono left bearing shifts the outline within its cell.
  lines     The tables that set line height disagree, so lines are spaced differently from one system to the next.
  siblings  The roman and the italic of a family set different line heights, so a line grows where a word is italic.
  naming    The family name, licence or version is missing or not Compose's.
  embedding The font asks apps not to embed it. The Open Font License lets everyone.
  order     The feature list is not sorted by tag, which some shapers rely on.
"""
from fontTools.ttLib import TTFont

from tools.lib.checks import Fault
from tools.lib.fonts import FILES, webfont

REWRITTEN = {"head", "loca", "glyf", "GlyphOrder"}  # WOFF2 packs these its own way; glyf is compared glyph by glyph
NAMES = {1: "family name", 5: "version", 6: "PostScript name", 13: "licence", 14: "licence address"}


def line_metrics(font):
    hhea, os2 = font["hhea"], font["OS/2"]
    return (hhea.ascent, hhea.descent, hhea.lineGap), (os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap)


def differing(ttf, woff2):
    """Tables that differ between the two files of one font."""
    tags = (set(ttf.keys()) | set(woff2.keys())) - {"DSIG"}
    out = [t for t in sorted(tags - REWRITTEN) if t not in ttf or t not in woff2 or ttf.getTableData(t) != woff2.getTableData(t)]
    if ttf.getGlyphOrder() != woff2.getGlyphOrder() or any(ttf["glyf"][g] != woff2["glyf"][g] for g in ttf.getGlyphOrder()):
        out.append("glyf")
    return out


def bearings(font):
    out = []
    glyf = font["glyf"]
    for name in font.getGlyphOrder():
        glyph = glyf[name]
        if glyph.numberOfContours:
            glyph.recalcBounds(glyf)
            stored = font["hmtx"][name][1]
            if stored != glyph.xMin:
                out.append(Fault("bearing", name, f"left bearing {stored}, outline starts at {glyph.xMin}"))
    return out


def whole(label, path):
    font, out = TTFont(path), []
    if label == "Mono":
        out.extend(bearings(font))
    if webfont(path).exists():
        out += [Fault("webfont", tag, f"differs from {path.name}") for tag in differing(font, TTFont(webfont(path)))]
    else:
        out.append(Fault("webfont", webfont(path).name, "is not there"))
    hhea, typo = line_metrics(font)
    if hhea != typo:
        out.append(Fault("lines", "hhea, OS/2", f"{hhea} and {typo}"))
    if not font["OS/2"].fsSelection & 1 << 7:
        out.append(Fault("lines", "OS/2", "Use Typo Metrics is off"))
    if label.endswith("Italic"):
        roman = line_metrics(TTFont(FILES[label.removesuffix("Italic")]))[0]
        if roman != hhea:
            out.append(Fault("siblings", "hhea", f"{hhea}, and the roman has {roman}"))
    names = {i: font["name"].getDebugName(i) or "" for i in NAMES}
    out += [Fault("naming", NAMES[i], "is missing") for i, text in names.items() if not text]
    if not names[1].startswith("Compose "):
        out.append(Fault("naming", names[1], "is not a Compose family"))
    if font["OS/2"].fsType:
        out.append(Fault("embedding", "OS/2", f"fsType is {font['OS/2'].fsType}, not 0"))
    for table in ("GSUB", "GPOS"):
        tags = [r.FeatureTag for r in font[table].table.FeatureList.FeatureRecord] if table in font else []
        if tags != sorted(tags):
            out.append(Fault("order", table, "features are not sorted"))
    return out
