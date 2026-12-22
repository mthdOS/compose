#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Put the layout tables in the order the OpenType specification requires, and label what a user can switch on.

The base fonts list GSUB features out of alphabetical order (tnum and pnum come after features that sort later). The
specification asks for the list sorted by tag, and the OpenType Sanitizer warns about it; a shaper that searches the
list by tag could miss a feature. This pass sorts the feature list and rewrites every index that points into it: the
language systems' feature lists and required features, and the feature variations' substitutions.

Compose Mono's stylistic sets also get a name each (the other families' already have one), so a font menu can say
what ss01 to ss05 do.

Rewrites fonts/Compose*/variable/*.ttf and webfonts/*.woff2 in place. Safe to run twice.
"""
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot

ROOT = Path(__file__).resolve().parent.parent
NO_REQUIRED = 0xFFFF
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


def webfont(path):
    if "fvar" not in TTFont(path, lazy=True):
        return path.parent.parent / "webfonts" / "ComposeMono-Variable.woff2"
    return path.parent.parent / "webfonts" / (path.stem.split("[")[0].removesuffix("-Italic") + (
        "-VariableItalic" if "Italic" in path.stem else "-Variable") + ".woff2")


def fix(path):
    font = TTFont(path)
    sorted_gsub = sort_features(font["GSUB"].table)
    named = name_sets(font) if "fvar" not in font else 0
    if sorted_gsub or named:
        for target, flavor in ((path, None), (webfont(path), "woff2")):
            font.flavor = flavor
            font.save(target)
    print(f"{path.relative_to(ROOT)}: feature list {'sorted' if sorted_gsub else 'already sorted'}, "
          f"{named} stylistic sets named")


if __name__ == "__main__":
    for family in ("ComposeSans", "ComposeSerif", "ComposeMono"):
        for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf")):
            fix(path)
