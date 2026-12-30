"""Where the Compose fonts are, and the one way to save them.

Every family ships as a TTF in fonts/<Family>/variable and as the same font in WOFF2 in fonts/<Family>/webfonts.
"""
import sys
from multiprocessing import Process
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / "sources"
REPORTS = ROOT / "reports"  # written by the checks, ignored by git
FAMILIES = ("ComposeSans", "ComposeSerif", "ComposeMono")
FILES = {
    "Sans": ROOT / "fonts/ComposeSans/variable/ComposeSans[opsz,wght].ttf",
    "SansItalic": ROOT / "fonts/ComposeSans/variable/ComposeSans-Italic[opsz,wght].ttf",
    "Serif": ROOT / "fonts/ComposeSerif/variable/ComposeSerif[opsz,wght].ttf",
    "SerifItalic": ROOT / "fonts/ComposeSerif/variable/ComposeSerif-Italic[opsz,wght].ttf",
    "Mono": ROOT / "fonts/ComposeMono/variable/ComposeMono.ttf",
}
MASTERS = (100, 400, 950)  # the weights that are drawn; every other weight is a mix of two of them


def class_of(label):
    """The kind of typeface a file in FILES is, and so the kind it is compared with."""
    return {"Sans": "sans", "Seri": "serif", "Mono": "mono"}[label[:4]]


def weights_of(label):
    return (400,) if label == "Mono" else MASTERS


def font_paths(*families, italic=True):
    """The TTF files of these families (all three when none is named), the only files a step reads and rewrites."""
    return [path for family in families or FAMILIES
            for path in sorted((ROOT / "fonts" / family / "variable").glob("*.ttf"))
            if italic or "Italic" not in path.stem]


def each(work, paths):
    """Do the same work on several files at once, each in a process of its own. No file reads another."""
    running = [(path, Process(target=work, args=(path,))) for path in paths]
    for _, process in running:
        process.start()
    for _, process in running:
        process.join()
    failed = [path.name for path, process in running if process.exitcode]
    if failed:
        sys.exit(f"{work.__name__} failed on {', '.join(failed)}; the error is above")


def webfont(path):
    """The WOFF2 file that goes with a TTF file."""
    family = path.stem.split("[")[0]
    style = "VariableItalic" if family.endswith("-Italic") else "Variable"
    return path.parent.parent / "webfonts" / f"{family.removesuffix('-Italic')}-{style}.woff2"


def save(font, path):
    """Write a font as TTF and as WOFF2, so the two never differ."""
    for target, flavor in ((path, None), (webfont(path), "woff2")):
        target.parent.mkdir(parents=True, exist_ok=True)
        font.flavor = flavor
        font.save(target)


def at_weight(path, weight, opsz=None):
    """A font fixed at one weight. A font without a weight axis comes back as it is."""
    font = TTFont(path)
    if "fvar" not in font:
        return font
    location = {a.axisTag: a.defaultValue for a in font["fvar"].axes}
    for tag, value in (("wght", weight), ("opsz", opsz)):
        axis = next((a for a in font["fvar"].axes if a.axisTag == tag), None)
        if axis and value is not None:
            location[tag] = max(axis.minValue, min(axis.maxValue, value))
    return instantiateVariableFont(font, location, inplace=False)
