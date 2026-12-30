"""The well-made fonts Compose is compared with, by type. They come with macOS and are only read, never copied.

A font is only ever compared with fonts of its own type: a serif is not a worse sans, and a monospaced font spaces
its letters for another reason. Being widely used for long reading, and being on every Mac, is what puts a font here.
"""
import logging
from pathlib import Path

from fontTools.ttLib import TTCollection, TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from tools.lib.face import face_of

logging.getLogger("fontTools").setLevel(logging.ERROR)  # it warns about padding in the names of several macOS fonts
FOLDERS = [Path("/System/Library/Fonts"), Path("/System/Library/Fonts/Supplemental"), Path("/Library/Fonts")]
REGULAR = ("Regular", "Roman", "Book")  # what the plain style is called inside a collection
REFERENCES = {
    "sans": {
        "Avenir": "Avenir.ttc", "Gill Sans": "GillSans.ttc", "Helvetica Neue": "HelveticaNeue.ttc",
        "SF Pro": "SFNS.ttf", "Seravek": "Seravek.ttc", "Tahoma": "Tahoma.ttf", "Trebuchet MS": "Trebuchet MS.ttf",
        "Verdana": "Verdana.ttf",
    },
    "serif": {
        "Athelas": "Athelas.ttc", "Baskerville": "Baskerville.ttc", "Charter": "Charter.ttc", "Georgia": "Georgia.ttf",
        "Hoefler Text": "Hoefler Text.ttc", "Iowan Old Style": "Iowan Old Style.ttc", "Palatino": "Palatino.ttc",
        "Times New Roman": "Times New Roman.ttf",
    },
    "mono": {
        "Andale Mono": "Andale Mono.ttf", "Courier New": "Courier New.ttf", "Menlo": "Menlo.ttc",
        "Monaco": "Monaco.ttf", "PT Mono": "PTMono.ttc", "SF Mono": "SFNSMono.ttf",
    },
}


def open_reference(family, file):
    """The plain style of an installed font, or None when it is not installed."""
    path = next((folder / file for folder in FOLDERS if (folder / file).exists()), None)
    if path is None:
        return None
    if path.suffix != ".ttc":
        font = TTFont(path)
        if "fvar" not in font:
            return font
        weight = {"wght": 400}
        return instantiateVariableFont(font, {a.axisTag: weight.get(a.axisTag, a.defaultValue) for a in font["fvar"].axes})
    for font in TTCollection(path).fonts:
        if font["name"].getDebugName(1) == family and font["name"].getDebugName(2) in REGULAR:
            return font
    return None


def reference_face(cls, family):
    font = open_reference(family, REFERENCES[cls][family])
    return font and face_of(font, family, cls)
