"""Check every Compose font. Run from the repo root:

    bun run --cwd packages/fonts check:fonts                       every check, on every file and weight
    bun run --cwd packages/fonts check:fonts --quick               without outlines, the slow one
    bun run --cwd packages/fonts check:fonts --only kerning mask   some of the checks
    bun run --cwd packages/fonts check:fonts --font Serif          one of the files
    bun run --cwd packages/fonts check:fonts --all                 list the known faults too
    bun run --cwd packages/fonts check:fonts --svg                 draw what the mask check found, in reports/
    bun run --cwd packages/fonts check:fonts --update              accept the fonts as they are

It fails on a fault that is not in tools/known-faults.txt, so a change that makes the fonts worse stands out from what
was already wrong. That file is a list of things to fix, not of things that are fine. Each check says at its top what
its faults mean.
"""
import argparse
import sys
from collections import Counter, defaultdict
from functools import lru_cache
from importlib import import_module
from multiprocessing import Pool

from tools.lib.dots import draw
from tools.lib.face import Face, compose_face
from tools.lib.fonts import FILES, REPORTS, ROOT, class_of, weights_of

CHECKS = ("kerning", "spacing", "mask", "curvature", "consistency", "legibility", "figures", "features", "files",
          "outlines")
SLOW = ("outlines",)
KNOWN = ROOT / "tools" / "known-faults.txt"
SHOWN = 12  # faults of one kind listed before the rest are only counted


def check(name):
    return import_module(f"tools.checks.{name}")


def key(label, weight, name, fault):
    """How known-faults.txt names a fault. It leaves out the numbers, which move with every build."""
    return f"{label} {weight} {name} {fault.kind} {fault.glyph}"


def instance(job):
    label, weight = job
    return job, compose_face(label, weight).path


@lru_cache
def face_at(label, weight, path):
    return Face(f"{label} {weight}", class_of(label), path, weight)


def look(job):
    name, label, weight, path = job
    return label, weight, name, check(name).faults(face_at(label, weight, path))


def find(names, labels):
    """Every fault: [(label, weight, check, Fault)]. The weight is `all` for a fault of the whole file."""
    out = []
    by_face = [n for n in names if hasattr(check(n), "faults")]
    side_by_side = [n for n in names if hasattr(check(n), "across")]
    if by_face or side_by_side:
        with Pool() as pool:
            # across() compares files with each other, so it needs them all even when only one is asked for
            paths = dict(pool.map(instance, [(label, w) for label in FILES for w in weights_of(label)], chunksize=1))
            jobs = [(n, label, w, path) for n in by_face for (label, w), path in paths.items() if label in labels]
            for label, weight, name, faults in pool.imap(look, jobs, chunksize=1):
                out += [(label, weight, name, f) for f in faults]
        faces = {(label, w): face_at(label, w, path) for (label, w), path in paths.items()}
        for name in side_by_side:
            out += [(label, "all", name, f) for label, faults in check(name).across(faces).items() if label in labels
                    for f in faults]
    for name in names:
        if hasattr(check(name), "whole"):
            out += [(label, "all", name, f) for label in labels for f in check(name).whole(label, FILES[label])]
    return out


def show(found, known, everything):
    """Print the faults by check and kind. Known ones are only counted, unless everything is asked for."""
    groups = defaultdict(list)
    for label, weight, name, fault in found:
        groups[name, fault.kind].append((label, weight, fault, key(label, weight, name, fault) in known))
    for (name, kind), rows in groups.items():
        old = sum(row[3] for row in rows)
        print(f"\n{name}: {kind}  {len(rows) - old} new, {old} known")
        listed = [row for row in rows if everything or not row[3]]
        for label, weight, fault, _ in listed if everything else listed[:SHOWN]:
            print(f"  {label:<11} {weight:<4} {fault.glyph:<4} {fault.note}")
        if not everything and len(listed) > SHOWN:
            print(f"  and {len(listed) - SHOWN} more: --all lists them")


def draw_overlays(labels):
    mask = check("mask")
    for label in labels:
        for weight in weights_of(label):
            face = compose_face(label, weight)
            wrong = {(f.kind, f.glyph) for f in mask.faults(face)}
            for kind, glyph, one, two, xs, ys in mask.comparisons(face):
                if (kind, glyph) in wrong:
                    code = "-".join(f"{ord(c):04x}" for c in glyph)  # H and h are one file name on macOS
                    path = REPORTS / "mask" / f"{label}-{weight}-{kind}-{code}.svg"
                    draw(path, f"{label} {weight}, {kind} {glyph}", one, two, xs, ys, (0, face.xh, face.cap))
                    print(path.relative_to(ROOT))


def main():
    options = argparse.ArgumentParser(description="Check every Compose font.")
    options.add_argument("--only", nargs="+", choices=CHECKS, default=CHECKS, metavar="CHECK", help=", ".join(CHECKS))
    options.add_argument("--font", nargs="+", choices=FILES, default=list(FILES), metavar="FILE", help=", ".join(FILES))
    options.add_argument("--quick", action="store_true", help="leave out outlines, the slow check")
    options.add_argument("--all", action="store_true", help="list the known faults too")
    options.add_argument("--svg", action="store_true", help="draw what the mask check found, in reports/mask")
    options.add_argument("--update", action="store_true", help="write what is found to tools/known-faults.txt")
    args = options.parse_args()

    names = [n for n in args.only if not (args.quick and n in SLOW)]
    if args.svg:
        draw_overlays(args.font)
        return
    found = find(names, args.font)
    now = {key(*row) for row in found}
    known = set(KNOWN.read_text().splitlines()) if KNOWN.exists() else set()
    checked = {line for line in known if line.split(" ")[0] in args.font and line.split(" ")[2] in names}

    show(found, set() if args.update else known, args.all)
    if args.update:
        KNOWN.write_text("".join(f"{line}\n" for line in sorted(known - checked | now)))
        print(f"\n{len(now)} faults written to {KNOWN.relative_to(ROOT)}")
        return
    new, fixed = now - known, checked - now
    per_check = Counter(name for _, _, name, _ in found)
    print("\n" + ", ".join(f"{n} {per_check[n]}" for n in names))
    print(f"{len(new)} new, {len(now & known)} known, {len(fixed)} fixed" + (" (--update takes them off the list)" if fixed else ""))
    sys.exit(1 if new else 0)


if __name__ == "__main__":
    main()
