"""Show which characters a build changed. Run from the repo root:

    bun run --cwd packages/fonts diff                  the fonts on disk against the last commit
    bun run --cwd packages/fonts diff main             against another branch or commit
    bun run --cwd packages/fonts diff main --svg       and draw each change in reports/diff: red is gone, blue is new

It lays the two drawings over each other as dots, so a point that moved without moving the outline is not a change.
"""
import argparse
import subprocess
import tempfile
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

from tools.lib.dots import differing, dots, draw, grid
from tools.lib.face import Face, compose_face
from tools.lib.fonts import FILES, REPORTS, ROOT, class_of, weights_of

LEAST = 6  # dots: fewer than this is an outline rounded another way


def committed(label, rev, folder):
    """The font file of a commit, written to a folder so it can be opened."""
    path = folder / f"{label}.ttf"
    name = f"./{FILES[label].relative_to(ROOT)}"
    path.write_bytes(subprocess.run(["git", "show", f"{rev}:{name}"], cwd=ROOT, capture_output=True, check=True).stdout)
    return path


@lru_cache
def face_at(label, weight, path):
    return Face(f"{label} {weight}", class_of(label), path, weight)


def instance(job):
    label, weight, path = job
    return compose_face(label, weight, path=path).path


def compare(job):
    label, weight, old_path, new_path, svg = job
    old, new = face_at(label, weight, old_path), face_at(label, weight, new_path)
    out = []
    for code in sorted(old.cmap.keys() | new.cmap.keys()):
        c = chr(code)
        if code not in new.cmap or code not in old.cmap:
            out.append((c, "added" if code in new.cmap else "removed"))
            continue
        a, b = old.name(c), new.name(c)
        notes = []
        if abs(old.adv(a) - new.adv(b)) > 0.5:
            notes.append(f"advance {old.adv(a):.0f} to {new.adv(b):.0f}")
        boxes = [box for box in (old.bounds(a), new.bounds(b)) if box]
        if boxes:
            low, high = [min(v) - 10 for v in zip(*boxes)], [max(v) + 10 for v in zip(*boxes)]
            xs, ys = grid(low[0], low[1], high[2], high[3])
            one, two = dots(old.contours(a), xs, ys), dots(new.contours(b), xs, ys)
            count = int(differing(one, two).sum())
            if count >= LEAST:
                notes.append(f"{count} dots")
                if svg:
                    draw(REPORTS / "diff" / f"{label}-{weight}-{code:04x}.svg", f"{label} {weight} {c}", one, two, xs, ys,
                         (0, new.xh, new.cap))
        if notes:
            out.append((c, ", ".join(notes)))
    return label, weight, out


def main():
    options = argparse.ArgumentParser(description="Show which characters a build changed.")
    options.add_argument("rev", nargs="?", default="HEAD", help="a branch or commit (default: HEAD)")
    options.add_argument("--svg", action="store_true", help="draw each change in reports/diff")
    args = options.parse_args()

    pairs = [(label, weight) for label in FILES for weight in weights_of(label)]
    with tempfile.TemporaryDirectory(prefix="compose-fonts-") as folder, Pool() as pool:
        old = {label: committed(label, args.rev, Path(folder)) for label in FILES}
        paths = pool.map(instance, [(label, w, path) for label, w in pairs for path in (old[label], FILES[label])], chunksize=1)
        jobs = [(label, w, paths[2 * i], paths[2 * i + 1], args.svg) for i, (label, w) in enumerate(pairs)]
        for label, weight, changed in pool.imap(compare, jobs, chunksize=1):
            print(f"{label} {weight}: {len(changed)} characters changed")
            for c, note in changed:
                print(f"  {c}  {note}")


if __name__ == "__main__":
    main()
