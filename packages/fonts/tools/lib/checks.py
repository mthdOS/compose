"""What a check gives back, and how one of its measures becomes a score.

A check is a file in tools/checks. It has up to three parts:

    faults(face)    what is wrong, as a list of Fault. `bun run check:fonts` lists them.
    measure(face)   numbers that say how good a font is at this, for any font. `bun run score` compares them.
    SCORED          which of those numbers count, as {name: Scored}.
"""
from typing import Literal, NamedTuple


class Fault(NamedTuple):
    kind: str    # one word, explained at the top of the check
    glyph: str   # the letter, pair or feature it is about
    note: str    # by how much, in words
    x: float = 0.0  # where on the glyph, in units, for a drawing of it
    y: float = 0.0


class Scored(NamedTuple):
    weight: float  # its share of the check's score, next to the check's other measures
    best: Literal["low", "high", "near", "share"]
    # low, high: the score is the share of the other fonts that do no better
    # near: there is no better or worse, only usual: full marks inside the middle half of the other fonts
    # share: the number is already a share, from 0 to 1
    tuned: bool = False  # Compose was adjusted toward this very number, so it also gets a score without it
