"""Consistency: do letters that share a stroke or a line draw it the same way?

  stem      An upright stroke is thicker or thinner than those of the other letters of its case.
  bar       The same for a level stroke.
  height    A flat top or foot does not reach the line the others reach.
  overshoot A round letter passes that line by more or less than the other rounds do.
  weight    A stroke does not get thicker from Thin to Regular to Black.
  family    Sans, Serif and Mono differ in how tall their letters stand, so they do not mix on one line.
"""
import numpy as np

from tools.lib.checks import Fault, Scored

STEMS = {"small": "bdhiklmnpqru", "capital": "BDEFHIKLNPR"}
BARS = {  # letter: (which level stroke, counted from the foot, and the stretch of its width where nothing else joins it)
    "E": (0, 0.5, 0.85), "L": (0, 0.5, 0.85), "Z": (0, 0.5, 0.85), "H": (0, 0.45, 0.55), "F": (-1, 0.5, 0.85),
    "T": (-1, 0.15, 0.3),
}
LINES = {  # line: (which end, letters flat on it, letters that pass it because they are round)
    "x-height": ("top", "vwxz", "aceo"), "cap height": ("top", "BDEFHIKLNPRTZ", "CGOQS"),
    "small baseline": ("bottom", "hikmnrxz", "bceosu"), "capital baseline": ("bottom", "ABDEFHIKLMNPRTXZ", "CGOSU"),
    "ascender": ("top", "bdhkl", ""), "descender": ("bottom", "pq", ""),
}
STROKE = 0.08      # share: a stroke this far off its group's is seen as another weight
FLAT_OFF = 3.0     # units
ROUND_OFF = 6.0    # units: overshoot follows a letter's width a little
FAMILY_OFF = 0.02  # share of the x-height or cap height of Sans
SCORED = {
    "stem_spread": Scored(3, "low"), "bar_spread": Scored(2, "low"), "flat_spread": Scored(2, "low"),
    "foot_spread": Scored(1, "low"), "overshoot": Scored(2, "near"),
}


def stems(face):
    """{case: {letter: thickness of its first upright stroke}}. Read at five heights, keeping the second thinnest: a
    bowl or an arm that joins the stroke makes it look thicker at some of them."""
    out = {}
    for case, letters in STEMS.items():
        top = face.xh if case == "small" else face.cap
        out[case] = {}
        for c in letters:
            first = [runs[0][1] - runs[0][0] for up in (0.2, 0.35, 0.5, 0.65, 0.8) if (runs := face.runs(face.name(c), up * top))]
            out[case][c] = sorted(first)[1]
    return out


def bars(face):
    """{letter: thickness of a level stroke} of the capitals."""
    out = {}
    for c, (which, start, stop) in BARS.items():
        left, _, right, _ = face.bounds(face.name(c))
        runs = [face.runs(face.name(c), left + at * (right - left), vertical=True) for at in np.linspace(start, stop, 6)]
        out[c] = float(np.median([r[which][1] - r[which][0] for r in runs if r]))
    return out


def reach(face, end, letters):
    get = face.ymax if end == "top" else face.ymin
    return {c: float(get(c)) for c in letters}


def outliers(kind, groups, note):
    for case, group in groups.items():
        usual = float(np.median(list(group.values())))
        for c, value in group.items():
            if abs(value - usual) > max(STROKE * usual, 2.0):
                yield Fault(kind, c, f"{value:.0f} units thick, and the {case} letters' {note} is {usual:.0f}")


def faults(face):
    out = [*outliers("stem", stems(face), "stem")]
    if face.cls != "serif":  # a serif's level strokes are thinned letter by letter
        out += outliers("bar", {"capital": bars(face)}, "bar")
    for line, (end, flat, rounds) in LINES.items():
        flats = reach(face, end, flat)
        usual = float(np.median(list(flats.values())))
        out += [Fault("height", c, f"{y - usual:+.0f} units off the {line}", 0, y) for c, y in flats.items()
                if abs(y - usual) > FLAT_OFF]
        passing = {c: y - usual for c, y in reach(face, end, rounds).items()}
        if passing:
            common = float(np.median(list(passing.values())))
            out += [Fault("overshoot", c, f"passes the {line} by {abs(past):.0f} units, the others by {abs(common):.0f}", 0, usual)
                    for c, past in passing.items() if abs(past - common) > ROUND_OFF]
    return out


def across(faces):
    """Faults that only show with every file side by side. faces: {(label, weight): Face}. Returns {label: [Fault]}."""
    out = {}
    for label in {label for label, _ in faces}:
        drawn = [faces[key] for key in sorted(faces) if key[0] == label]
        for case in STEMS:
            thick = [float(np.median(list(stems(f)[case].values()))) for f in drawn]
            if thick != sorted(set(thick)):
                out.setdefault(label, []).append(Fault("weight", case, f"stems are {', '.join(f'{t:.0f}' for t in thick)}"))
    base = faces.get(("Sans", 400))
    for (label, weight), face in faces.items():
        if base and weight == 400:
            for what in ("xh", "cap"):
                off = getattr(face, what) / getattr(base, what) - 1
                if abs(off) > FAMILY_OFF:
                    name = {"xh": "x-height", "cap": "cap height"}[what]
                    out.setdefault(label, []).append(Fault("family", name, f"{off:+.1%} against Sans"))
    return out


def measure(face):
    spread = lambda groups: float(np.mean([np.std(list(g.values())) / np.mean(list(g.values())) for g in groups.values()]))
    flats = [np.ptp(list(reach(face, end, flat).values())) for end, flat, _ in LINES.values() if end == "top"]
    feet = [np.ptp(list(reach(face, end, flat).values())) for line, (end, flat, _) in LINES.items() if "baseline" in line]
    passing = [np.mean(list(reach(face, "top", rounds).values())) - np.median(list(reach(face, "top", flat).values()))
               for flat, rounds in ((LINES["x-height"][1], "ceo"), (LINES["cap height"][1], "CGO"))]
    return {"stem_spread": spread(stems(face)), "bar_spread": spread({"capital": bars(face)}),
            "flat_spread": float(max(flats) / face.xh), "foot_spread": float(max(feet) / face.xh),
            "overshoot": float(np.mean(passing) / face.xh)}
