"""Put the layout tables in the order the OpenType specification requires, and label what a user can switch on.

The base fonts list GSUB features out of alphabetical order (tnum and pnum come after features that sort later). The
specification asks for the list sorted by tag, and the OpenType Sanitizer warns about it; a shaper that searches the
list by tag could miss a feature. This pass sorts the feature list and rewrites every index that points into it: the
language systems' feature lists and required features, and the feature variations' substitutions.

Compose Mono's stylistic sets also get a name each (the other families' already have one), so a font menu can say
what ss01 to ss05 do.

The underline and the strikeout are drawn by the app, from numbers in the font. Both get the hyphen's thickness, which is
that of a letter's thin parts, so a line reads as belonging to the text at every weight: `text-decoration-thickness:
from-font` uses it. The underline starts halfway from the baseline to the foot of p, and the strikeout lies where the
hyphen does.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""

from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import otTables as ot
from fontTools.varLib import builder
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.fonts import ROOT, each, font_paths, save

NO_REQUIRED = 0xFFFF
AXES = {100: (-1.0, -1.0, 0.0), 950: (0.0, 1.0, 1.0)}  # Thin's and Black's places on the weight axis
MONO_SETS = {"ss01": "Spurless G", "ss02": "Single-storey a", "ss03": "Alternate ampersand",
             "ss04": "Alternate registered sign", "ss05": "Long s"}


def sort_features(table):
    """Sort a GSUB or GPOS table's feature list by tag (stable), renumbering every reference. True if it moved."""
    records = table.FeatureList.FeatureRecord
    order = sorted(range(len(records)), key=lambda i: records[i].FeatureTag)
    if order == list(range(len(records))):
        return False
    new = {old: i for i, old in enumerate(order)}
    table.FeatureList.FeatureRecord = [records[i] for i in order]
    for script in table.ScriptList.ScriptRecord:
        systems = [script.Script.DefaultLangSys] if script.Script.DefaultLangSys else []
        systems += [record.LangSys for record in script.Script.LangSysRecord]
        for system in systems:
            system.FeatureIndex = sorted(new[i] for i in system.FeatureIndex)
            if system.ReqFeatureIndex != NO_REQUIRED:
                system.ReqFeatureIndex = new[system.ReqFeatureIndex]
    variations = getattr(table, "FeatureVariations", None)
    for record in variations.FeatureVariationRecord if variations else []:
        for sub in record.FeatureTableSubstitution.SubstitutionRecord:
            sub.FeatureIndex = new[sub.FeatureIndex]
    return True


def name_sets(font):
    """Give each stylistic set that has no name one from MONO_SETS. Returns how many were named."""
    name, count = font["name"], 0
    first = max([r.nameID for r in name.names] + [255]) + 1
    for record in font["GSUB"].table.FeatureList.FeatureRecord:
        label = MONO_SETS.get(record.FeatureTag)
        if label is None or record.Feature.FeatureParams is not None:
            continue
        name.setName(label, first + count, 3, 1, 0x409)
        params = ot.FeatureParamsStylisticSet()
        params.Version, params.UINameID = 0, first + count
        record.Feature.FeatureParams = params
        count += 1
    return count


def set_lines(font, path):
    """Set the underline and the strikeout from the hyphen, at Regular and, in a variable font, as it changes with weight."""
    def measure(f):
        hyphen, foot = (f["glyf"][f.getBestCmap()[ord(c)]] for c in "-p")
        thick = hyphen.yMax - hyphen.yMin
        return {"unds": thick, "undo": round(foot.yMin / 2), "strs": thick, "stro": hyphen.yMax}

    regular, post, os2 = measure(font), font["post"], font["OS/2"]
    post.underlineThickness, post.underlinePosition = regular["unds"], regular["undo"]
    os2.yStrikeoutSize, os2.yStrikeoutPosition = regular["strs"], regular["stro"]
    if "fvar" not in font:
        return
    masters = [measure(instantiateVariableFont(TTFont(path), {"wght": w})) for w in AXES]
    regions = builder.buildVarRegionList([{"wght": axis} for axis in AXES.values()], [a.axisTag for a in font["fvar"].axes])
    tags = sorted(regular)
    data = builder.buildVarData([0, 1], [[m[tag] - regular[tag] for m in masters] for tag in tags], optimize=False)
    table = font["MVAR"] = newTable("MVAR")
    table.table = ot.MVAR()
    table.table.Version, table.table.Reserved, table.table.ValueRecordSize = 0x00010000, 0, 8
    table.table.VarStore = builder.buildVarStore(regions, [data])
    table.table.ValueRecord = []
    for i, tag in enumerate(tags):
        record = ot.MetricsValueRecord()
        record.ValueTag, record.VarIdx = tag, i
        table.table.ValueRecord.append(record)
    table.table.ValueRecordCount = len(tags)


def fix(path):
    font = TTFont(path)
    sorted_gsub = sort_features(font["GSUB"].table)
    named = name_sets(font) if "fvar" not in font else 0
    set_lines(font, path)
    save(font, path)
    print(f"{path.relative_to(ROOT)}: feature list {'sorted' if sorted_gsub else 'already sorted'}, "
          f"{named} stylistic sets named, underline {font['post'].underlineThickness} thick")


def main():
    each(fix, font_paths())


if __name__ == "__main__":
    main()
