"""Score Compose Sans, Serif and Mono against well-made fonts of the same type. Run from the repo root on a Mac:

    bun run --cwd packages/fonts score

Prints a table for each type and writes proof/score.json, which proof/score.html draws. The other fonts come with macOS
(tools/lib/references.py) and are only measured. Sans is compared with sans, Serif with serif and Mono with mono.

What keeps it fair:
- Every font goes through the same measures at its Regular weight, in x-heights, so none wins by being drawn bigger.
- Compose is never part of what it is scored against, and neither is any other font.
- WEIGHTS below is an opinion. The rank is worked out again for 1000 random versions of it, and the table shows how far
  it moves: a rank that holds does not depend on the opinion.
- Some measures are numbers Compose was adjusted toward. The score is also given without them.
- A score says how a font compares on what is measured here. It does not say which font is better to read.
"""
import json
import random
import sys
from functools import lru_cache
from importlib import import_module
from multiprocessing import Pool

import numpy as np

from tools.lib.face import Face, compose_face
from tools.lib.fonts import ROOT
from tools.lib.references import REFERENCES, reference_face

OUT = ROOT / "proof" / "score.json"
WEIGHTS = {  # what each check counts for, out of 100
    "spacing": 14, "kerning": 12, "legibility": 14, "consistency": 10, "mask": 5, "curvature": 10, "outlines": 10,
    "figures": 7, "features": 9, "proportions": 9,
}
COMPOSE = {"sans": "Sans", "serif": "Serif", "mono": "Mono"}
DRAWS = 1000


def scored(check):
    return import_module(f"tools.checks.{check}").SCORED


def instance(job):
    cls, family = job
    face = compose_face(COMPOSE[cls]) if family.startswith("Compose") else reference_face(cls, family)
    return job, face and face.path


@lru_cache
def face_at(cls, family, path):
    return Face(family, cls, path)


def measure(job):
    check, cls, family, path = job
    return cls, family, check, import_module(f"tools.checks.{check}").measure(face_at(cls, family, path))


def usual(value, others):
    """1 inside the middle half of the others, falling to 0 at one more such half outside it."""
    low, high = np.percentile(others, 25), np.percentile(others, 75)
    return max(0.0, 1 - max(low - value, value - high, 0.0) / max(high - low, 1e-9))


def points(how, value, others):
    """What one measure is worth, from 0 to 100."""
    if how.best == "share":
        return 100 * value
    if how.best == "near":
        return 100 * usual(value, others)
    no_better = [other >= value if how.best == "low" else other <= value for other in others]
    return 100 * sum(no_better) / len(no_better)


def by_check(mine, others, tuned=True):
    """{check: score} of one font against others of its type. A measure its type does not have is left out."""
    out = {}
    for check in WEIGHTS:
        rows = [(how.weight, points(how, mine[check][name], [o[check][name] for o in others]))
                for name, how in scored(check).items() if name in mine[check] and (tuned or not how.tuned)]
        if rows:
            out[check] = sum(w * p for w, p in rows) / sum(w for w, _ in rows)
    return out


def overall(checks, weights=WEIGHTS):
    return sum(checks[c] * weights[c] for c in checks) / sum(weights[c] for c in checks)


def ranks(table, family):
    """Where a font comes among its type when the weights are drawn at random around WEIGHTS: (best, usual, worst),
    leaving out the most extreme twentieth at either end."""
    rng = random.Random(7)
    places = []
    for _ in range(DRAWS):
        weights = {c: rng.gammavariate(w / 5, 1) for c, w in WEIGHTS.items()}
        mine = overall(table[family], weights)
        places.append(1 + sum(overall(checks, weights) > mine for name, checks in table.items() if name != family))
    return {name: int(np.percentile(places, at)) for name, at in (("best", 5), ("usual", 50), ("worst", 95))}


def main():
    wanted = [(cls, family) for cls in COMPOSE for family in (f"Compose {COMPOSE[cls]}", *REFERENCES[cls])]
    with Pool() as pool:
        paths = dict(pool.map(instance, wanted, chunksize=1))
        missing = [family for (_, family), path in paths.items() if path is None]
        if missing:
            print(f"Not installed, so left out: {', '.join(missing)}")
        if any(sum(1 for (c, _), path in paths.items() if c == cls and path) < 4 for cls in COMPOSE):
            sys.exit("Too few fonts to compare with. The score needs the fonts that come with macOS.")
        jobs = [(check, cls, family, path) for check in WEIGHTS for (cls, family), path in paths.items() if path]
        measured = {}
        for cls, family, check, values in pool.imap_unordered(measure, jobs, chunksize=1):
            measured.setdefault(cls, {}).setdefault(family, {})[check] = {k: round(float(v), 4) for k, v in values.items()}

    result = {}
    for cls in COMPOSE:
        fonts = {family: measured[cls][family] for (c, family) in wanted if c == cls and family in measured[cls]}
        peers = lambda family: [m for name, m in fonts.items() if name not in (family, f"Compose {COMPOSE[cls]}")]
        table = {family: by_check(mine, peers(family)) for family, mine in fonts.items()}
        order = sorted(fonts, key=lambda family: -overall(table[family]))
        result[cls] = {family: {
            "score": round(overall(table[family]), 1),
            "withoutTuned": round(overall(by_check(fonts[family], peers(family), tuned=False)), 1),
            "rank": ranks(table, family),
            "checks": {c: round(table[family][c]) for c in WEIGHTS if c in table[family]},
            "measures": {k: v for check in WEIGHTS for k, v in fonts[family][check].items()},
        } for family in order}

        print(f"\n{cls:<17}{'score':>6}{'untuned':>9}{'rank':>8}   " + " ".join(f"{c[:7]:>7}" for c in WEIGHTS))
        for family, row in result[cls].items():
            rank = f"{row['rank']['best']}–{row['rank']['worst']}"
            print(f"{family:<17}{row['score']:>6}{row['withoutTuned']:>9}{rank:>8}   "
                  + " ".join(f"{row['checks'].get(c, '–'):>7}" for c in WEIGHTS))
    OUT.write_text(json.dumps(result, indent=2) + "\n")
    print(f"\nWrote {OUT.relative_to(ROOT)}. `bun run proof` draws it at /proof/score.html.")


if __name__ == "__main__":
    main()
