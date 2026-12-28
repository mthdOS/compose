// Checks the grid's layout rules (src/lib/dnd.ts) on every arrangement of three items on three columns, with every
// move, resize and step from each: about 27 million calls. Run it with `node packages/ui/tests/exhaustive/dnd.ts`.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import {
  type DndCell,
  type DndRules,
  moveCell,
  overlaps,
  placeCell,
  sameLayout,
  settleLayout,
  sizeCell,
  stepCell,
} from "../../src/lib/dnd.ts";

interface Part {
  rules: DndRules;
  /** Whether the third item is fixed in place. */
  fixed: boolean;
  /** The column of the first item, which splits the work into equal parts. */
  x: number;
}

const COLUMNS = 3;
const ROWS = [0, 1, 2];
const SIZES = [1, 2];

const show = (layout: DndCell[]) =>
  layout.map(({ id, x, y, w, h }) => `${id} ${w}x${h} at ${x},${y}`).join("; ");

function checkPart({ rules, fixed, x }: Part) {
  const problems = new Map<string, string>();
  const seen = new Set<string>();
  let calls = 0;

  const expect = (ok: boolean, rule: string, example: () => string) => {
    if (!ok && !problems.has(rule)) problems.set(rule, example());
  };
  const expectValid = (layout: DndCell[], example: () => string) => {
    const inside = layout.every((cell) => cell.x >= 0 && cell.x + cell.w <= COLUMNS && cell.y >= 0);
    expect(inside, "every item is inside the grid", example);
    const apart = !layout.some((a) => layout.some((b) => overlaps(a, b)));
    expect(apart, "no two items overlap", example);
    calls += 1;
    expect(
      sameLayout(layout, settleLayout(layout, rules)),
      "a settled layout stays as it is",
      example,
    );
  };

  const checkChanges = (layout: DndCell[]) => {
    for (const cell of layout.filter((item) => !item.fixed)) {
      const drop = (to: DndCell, kind: "move" | "resize") => {
        calls += 1;
        const next = placeCell(layout, to, rules, kind);
        if (next) {
          expectValid(next, () => `${show(layout)}, then ${kind} to ${show([to])}: ${show(next)}`);
        }
        return next;
      };
      for (let column = 0; column < COLUMNS; column += 1) {
        for (let row = 0; row < 7; row += 1) {
          drop(moveCell(layout, cell, column, row, rules), "move");
        }
      }
      for (const w of [1, 2, 3]) {
        for (const h of [1, 2, 3]) {
          drop(sizeCell(cell, { x: 1, y: 1 }, w, h, rules), "resize");
          drop(sizeCell(cell, { x: -1, y: -1 }, w, h, rules), "resize");
        }
      }
      for (const kind of ["move", "resize"] as const) {
        for (const axis of ["x", "y"] as const) {
          for (const by of [1, -1] as const) {
            const step = stepCell(layout, cell, axis, by, rules, kind);
            expect(
              !step || drop(step, kind) !== undefined,
              "a step that is offered can be taken",
              () => `${show(layout)}, then ${kind} ${cell.id} by ${by} on ${axis}`,
            );
          }
        }
      }
    }
  };

  const cells = (id: string, columns: number[]) =>
    columns.flatMap((column) =>
      ROWS.flatMap((y) => SIZES.flatMap((w) => SIZES.map((h) => ({ id, x: column, y, w, h })))),
    );
  const everywhere = [...Array(COLUMNS).keys()];
  for (const a of cells("a", [x])) {
    for (const b of cells("b", everywhere)) {
      for (const c of cells("c", everywhere)) {
        const start = [a, b, fixed ? { ...c, fixed } : c];
        const layout = settleLayout(start, rules);
        calls += 1;
        const key = show(layout);
        if (seen.has(key)) continue;
        seen.add(key);
        expectValid(layout, () => `${show(start)}, settled: ${key}`);
        checkChanges(layout);
      }
    }
  }
  return { calls, problems: [...problems] };
}

if (isMainThread) {
  const parts: Part[] = [];
  for (const pack of ["vertical", "horizontal", "none"] as const) {
    for (const collision of ["push", "block"] as const) {
      for (const fixed of [false, true]) {
        for (let x = 0; x < COLUMNS; x += 1) {
          parts.push({ rules: { columns: COLUMNS, pack, collision }, fixed, x });
        }
      }
    }
  }
  let calls = 0;
  const work = async () => {
    for (let part = parts.shift(); part; part = parts.shift()) {
      const { rules, fixed } = part;
      const result = await new Promise<ReturnType<typeof checkPart>>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: part });
        worker.once("message", resolve);
        worker.once("error", reject);
      });
      calls += result.calls;
      for (const [rule, example] of result.problems) {
        const settings = `pack ${rules.pack}, collision ${rules.collision}${fixed ? ", c fixed" : ""}`;
        console.error(`Not true with ${settings}: ${rule}.\n  ${example}`);
        process.exitCode = 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, work));
  console.log(`${calls.toLocaleString("en")} calls checked.`);
} else {
  parentPort?.postMessage(checkPart(workerData as Part));
}
