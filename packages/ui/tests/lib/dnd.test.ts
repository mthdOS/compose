import { describe, expect, test } from "vitest";
import {
  type DndCell,
  type DndLayout,
  type DndRules,
  fitLayout,
  moveCell,
  overlaps,
  placeCell,
  settleLayout,
  sizeCell,
  stepCell,
} from "@compose/ui/lib/dnd";

const RULES: DndRules = { collision: "push", columns: 6, pack: "vertical" };

const cell = (id: string, x: number, y: number, w = 2, h = 2, more: Partial<DndCell> = {}) => ({
  id,
  x,
  y,
  w,
  h,
  ...more,
});

/** `a:0,0 b:2,0` reads better in a failure than four objects. */
const places = (layout: DndLayout | null) =>
  layout?.map(({ id, x, y }) => `${id}:${x},${y}`).join(" ") ?? null;

const clashes = (layout: DndLayout) =>
  layout.filter((one) => layout.some((other) => overlaps(one, other))).map(({ id }) => id);

function move(layout: DndLayout, id: string, x: number, y: number, rules = RULES) {
  const from = layout.find((item) => item.id === id);
  if (!from) throw new Error(`No cell ${id}`);
  return placeCell(layout, { ...from, x, y }, rules, "move");
}

describe("settleLayout", () => {
  test("packs upwards and separates cells that overlap", () => {
    const layout = [cell("a", 0, 4), cell("b", 0, 4), cell("c", 2, 9)];
    expect(places(settleLayout(layout, RULES))).toBe("a:0,0 b:0,2 c:2,0");
  });

  test("packs towards the start within a row", () => {
    const layout = [cell("a", 2, 0), cell("b", 4, 0), cell("c", 3, 5)];
    expect(places(settleLayout(layout, { ...RULES, pack: "horizontal" }))).toBe(
      "a:0,0 b:2,0 c:0,5",
    );
  });

  test("keeps gaps without packing, and covers without collision", () => {
    const layout = [cell("a", 0, 3), cell("b", 0, 4)];
    expect(places(settleLayout(layout, { ...RULES, pack: "none" }))).toBe("a:0,3 b:0,5");
    expect(places(settleLayout(layout, { ...RULES, collision: "overlap" }))).toBe("a:0,3 b:0,4");
  });

  test("repairs numbers that cannot be drawn", () => {
    const layout = [
      cell("a", -3, Number.NaN, 99, 0),
      cell("b", 1.4, 1e12, Number.NaN, Number.POSITIVE_INFINITY),
    ];
    expect(settleLayout(layout, RULES)).toEqual([cell("a", 0, 0, 6, 1), cell("b", 1, 1, 1, 1000)]);
  });

  test("keeps the first of two cells with one id", () => {
    expect(places(settleLayout([cell("a", 0, 0), cell("a", 2, 0)], RULES))).toBe("a:0,0");
  });

  test("follows the items on screen: drops a cell with no item, adds one for an item with no cell", () => {
    const layout = [cell("a", 0, 0), cell("gone", 0, 2), cell("b", 0, 4)];
    expect(places(settleLayout(layout, RULES, ["a", "b", "new"]))).toBe("a:0,0 b:0,2 new:0,4");
  });

  test("leaves a fixed cell alone and packs around it", () => {
    const layout = [cell("a", 0, 0), cell("pin", 0, 1, 2, 1, { fixed: true }), cell("b", 0, 9)];
    expect(places(settleLayout(layout, RULES))).toBe("a:0,2 pin:0,1 b:0,4");
  });
});

describe("placeCell", () => {
  const stack = [cell("a", 0, 0), cell("b", 0, 2), cell("c", 0, 4)];

  test("a cell passes its neighbour once it covers half of it", () => {
    expect(places(move(stack, "a", 0, 1))).toBe("a:0,0 b:0,2 c:0,4");
    expect(places(move(stack, "a", 0, 2))).toBe("a:0,2 b:0,0 c:0,4");
    expect(places(move(stack, "c", 0, 3))).toBe("a:0,0 b:0,2 c:0,4");
    expect(places(move(stack, "c", 0, 2))).toBe("a:0,0 b:0,4 c:0,2");
  });

  test("the cells in the way move down, in order", () => {
    const layout = [cell("a", 0, 0), cell("b", 2, 0), cell("c", 2, 2)];
    expect(places(move(layout, "a", 2, 0))).toBe("a:2,0 b:2,2 c:2,4");
  });

  test("block refuses an occupied place, overlap covers it", () => {
    expect(move(stack, "a", 0, 2, { ...RULES, collision: "block" })).toBeNull();
    expect(places(move(stack, "a", 0, 1, { ...RULES, collision: "overlap" }))).toBe(
      "a:0,1 b:0,2 c:0,4",
    );
  });

  test("without packing it lands exactly there, but never on a fixed cell", () => {
    const layout = [cell("a", 0, 0), cell("b", 2, 0), cell("pin", 4, 0, 2, 2, { fixed: true })];
    const rules: DndRules = { ...RULES, pack: "none" };
    expect(places(move(layout, "a", 2, 1, rules))).toBe("a:2,1 b:2,3 pin:4,0");
    expect(move(layout, "a", 3, 0, rules)).toBeNull();
  });

  test("refuses to push anything past the last row", () => {
    const layout = [cell("a", 0, 0), cell("b", 2, 0)];
    expect(move(layout, "a", 2, 0, { ...RULES, maxRows: 2 })).toBeNull();
    expect(places(move(layout, "a", 4, 0, { ...RULES, maxRows: 2 }))).toBe("a:4,0 b:2,0");
  });

  test("a cell that grows pushes the ones under and beside it, not itself", () => {
    const layout = [cell("a", 0, 0), cell("b", 2, 0), cell("c", 0, 2)];
    expect(places(placeCell(layout, cell("a", 0, 0, 4, 3), RULES, "resize"))).toBe(
      "a:0,0 b:2,3 c:0,3",
    );
  });

  test("answers null for a cell that is not in the layout", () => {
    expect(placeCell(stack, cell("z", 0, 0), RULES, "move")).toBeNull();
  });

  test("never overlaps cells or leaves the grid, whatever is dragged where", () => {
    let seed = 7;
    const random = (below: number) => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed % below;
    };
    for (let round = 0; round < 400; round += 1) {
      const pack = (["vertical", "horizontal", "none"] as const)[random(3)] ?? "none";
      const rules: DndRules = { collision: "push", columns: 1 + random(8), pack };
      const layout = settleLayout(
        Array.from({ length: 1 + random(9) }, (_, index) =>
          cell(`${index}`, random(9), random(9), 1 + random(4), 1 + random(4), {
            fixed: false,
          }),
        ),
        rules,
      );
      const target = layout[random(layout.length)];
      if (!target) continue;
      const moved = moveCell(layout, target, random(12) - 2, random(12) - 2, rules);
      const sized = sizeCell(target, { x: 1, y: 1 }, random(9), random(9), rules);
      for (const next of [
        layout,
        placeCell(layout, moved, rules, "move"),
        placeCell(layout, sized, rules, "resize"),
        fitLayout(layout, 1 + random(6)),
      ]) {
        expect(next).not.toBeNull();
        expect(clashes(next ?? [])).toEqual([]);
        expect((next ?? []).every((item) => item.x >= 0 && item.y >= 0)).toBe(true);
      }
      expect(layout.every((item) => item.x + item.w <= rules.columns)).toBe(true);
    }
  });
});

describe("moveCell", () => {
  test("goes one place past the end, so a lone cell can still move down without packing", () => {
    const lone = cell("a", 0, 3);
    expect(moveCell([lone], lone, 0, 99, { ...RULES, pack: "none" }).y).toBe(5);
    expect(moveCell([lone], lone, 99, 99, { ...RULES, maxRows: 4 })).toMatchObject({ x: 4, y: 3 });
  });
});

describe("sizeCell", () => {
  const corner = { x: 1, y: 1 } as const;

  test("stops at its limits and at the edge of the grid", () => {
    const limited = cell("a", 2, 0, 2, 2, { maxH: 3, minW: 2 });
    expect(sizeCell(limited, corner, 0, 9, RULES)).toMatchObject({ h: 3, w: 2 });
    expect(sizeCell(limited, corner, 99, 1, RULES)).toMatchObject({ h: 1, w: 4 });
  });

  test("the grid wins over a minimum that does not fit", () => {
    expect(
      sizeCell(cell("a", 4, 0, 2, 2, { minW: 5 }), corner, 5, 2, { ...RULES, maxRows: 2 }),
    ).toMatchObject({ h: 2, w: 2 });
  });

  test("the far edge stays put when the start or top edge is pulled", () => {
    expect(sizeCell(cell("a", 2, 2), { x: -1, y: -1 }, 3, 4, RULES)).toMatchObject({
      h: 4,
      w: 3,
      x: 1,
      y: 0,
    });
  });

  test("holds its ratio from either axis", () => {
    const wide = cell("a", 0, 0, 2, 1, { ratio: 2 });
    expect(sizeCell(wide, corner, 4, 1, RULES)).toMatchObject({ h: 2, w: 4 });
    expect(sizeCell(wide, { x: 0, y: 1 }, 2, 3, RULES)).toMatchObject({ h: 3, w: 6 });
  });
});

describe("stepCell", () => {
  const stack = [cell("a", 0, 0), cell("b", 0, 2)];

  test("one press gets past a neighbour, however tall", () => {
    const step = stepCell(stack, cell("a", 0, 0), "y", 1, RULES, "move");
    expect(step && places(placeCell(stack, step, RULES, "move"))).toBe("a:0,2 b:0,0");
  });

  test("has nowhere to go at the edges", () => {
    expect(stepCell(stack, cell("a", 0, 0), "x", -1, RULES, "move")).toBeNull();
    expect(stepCell(stack, cell("b", 0, 2), "y", 1, RULES, "move")).toBeNull();
    expect(stepCell(stack, cell("a", 0, 0, 2, 1), "y", -1, RULES, "resize")).toBeNull();
  });

  test("resizes one column or row at a time", () => {
    expect(stepCell(stack, cell("a", 0, 0), "x", 1, RULES, "resize")).toMatchObject({ h: 2, w: 3 });
    expect(stepCell(stack, cell("a", 0, 0), "y", -1, RULES, "resize")).toMatchObject({
      h: 1,
      w: 2,
    });
  });
});

describe("fitLayout", () => {
  test("keeps the reading order in fewer columns", () => {
    const layout = [cell("c", 0, 2, 6, 1), cell("a", 0, 0, 3), cell("b", 3, 0, 3)];
    expect(places(fitLayout(layout, 2))).toBe("c:0,4 a:0,0 b:0,2");
    expect(places(fitLayout(layout, 6))).toBe("c:0,2 a:0,0 b:3,0");
  });
});
