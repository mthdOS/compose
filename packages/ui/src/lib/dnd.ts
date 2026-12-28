/**
 * The layout engine behind `Dnd`: where cells land when one is moved or resized. Pure, with no DOM. Every
 * result is worked out from the layout as it was before the gesture, so dragging a cell away again puts its
 * neighbours back where they were.
 *
 * The model (cells in columns and rows, packed after each change) follows dnd-grid by Matthew Blode and
 * react-grid-layout, both MIT.
 */

/** One item's place in the grid, in columns and rows. */
export interface DndCell {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  /** Columns per row to hold while resizing: `2` keeps a cell twice as wide as it is tall. */
  ratio?: number;
  /** Stays where it is: it cannot be moved or resized, and other cells go around it. */
  fixed?: boolean;
}

export type DndLayout = readonly DndCell[];

/** Which way cells close the gaps between them. */
export type DndPack = "vertical" | "horizontal" | "none";

/** What happens to the cells in the way: they make room, they refuse, or they are covered. */
export type DndCollision = "push" | "block" | "overlap";

export type DndKind = "move" | "resize";

/** The edge being pulled on each axis: -1 is the start or top, 1 the end or bottom, 0 neither. */
export interface DndEdge {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export interface DndRules {
  columns: number;
  maxRows?: number;
  pack: DndPack;
  collision: DndCollision;
}

/** Past this a row number is bad data, and browsers stop counting grid lines soon after. */
const ROW_LIMIT = 1000;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const whole = (value: number | undefined, fallback: number): number =>
  value === undefined || Number.isNaN(value) ? fallback : Math.round(value);

const bottomOf = (layout: DndLayout): number =>
  layout.reduce((bottom, cell) => Math.max(bottom, cell.y + cell.h), 0);

const sharesColumn = (a: DndCell, b: DndCell): boolean => a.x < b.x + b.w && b.x < a.x + a.w;
const sharesRow = (a: DndCell, b: DndCell): boolean => a.y < b.y + b.h && b.y < a.y + a.h;

export const overlaps = (a: DndCell, b: DndCell): boolean =>
  a.id !== b.id && sharesColumn(a, b) && sharesRow(a, b);

export const samePlace = (a: DndCell, b: DndCell): boolean =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

export const sameLayout = (a: DndLayout, b: DndLayout): boolean =>
  a.length === b.length &&
  a.every((cell, index) => {
    const other = b[index];
    return other !== undefined && other.id === cell.id && samePlace(cell, other);
  });

const readingOrder = (a: DndCell, b: DndCell): number => a.y - b.y || a.x - b.x;
const columnOrder = (a: DndCell, b: DndCell): number => a.x - b.x || a.y - b.y;

function fallUp(cell: DndCell, placed: DndLayout): DndCell {
  const above = placed.filter((other) => sharesColumn(cell, other) && other.y + other.h <= cell.y);
  return { ...cell, y: bottomOf(above) };
}

function pushDown(cell: DndCell, placed: DndLayout): DndCell {
  let next = cell;
  for (;;) {
    const hits = placed.filter((other) => overlaps(next, other));
    if (hits.length === 0) return next;
    next = { ...next, y: bottomOf(hits) };
  }
}

function pushAcross(cell: DndCell, placed: DndLayout, columns: number): DndCell {
  let next = cell;
  for (;;) {
    const hits = placed.filter((other) => overlaps(next, other));
    if (hits.length === 0) return next;
    const x = Math.max(...hits.map((other) => other.x + other.w));
    next = x + cell.w > columns ? { ...next, x: 0, y: next.y + 1 } : { ...next, x };
  }
}

function pullBack(cell: DndCell, placed: DndLayout): DndCell {
  const before = placed.filter((other) => sharesRow(cell, other) && other.x + other.w <= cell.x);
  return { ...cell, x: before.reduce((end, other) => Math.max(end, other.x + other.w), 0) };
}

/** Places cells one at a time, in the order given, around the fixed ones. */
function settle(order: DndLayout, { columns, pack }: DndRules): Map<string, DndCell> {
  const placed = order.filter((cell) => cell.fixed);
  for (const cell of order) {
    if (cell.fixed) continue;
    const pushed =
      pack === "horizontal" ? pushAcross(cell, placed, columns) : pushDown(cell, placed);
    // A cell that had to make room is already against the one that pushed it.
    if (pushed.y !== cell.y || pushed.x !== cell.x || pack === "none") placed.push(pushed);
    else placed.push(pack === "vertical" ? fallUp(cell, placed) : pullBack(cell, placed));
  }
  return new Map(placed.map((cell) => [cell.id, cell]));
}

const inOrderOf = (layout: DndLayout, places: Map<string, DndCell>): DndCell[] =>
  layout.map((cell) => places.get(cell.id) ?? cell);

function clean(cell: DndCell, columns: number): DndCell {
  const w = clamp(whole(cell.w, 1), 1, columns);
  return {
    ...cell,
    w,
    h: clamp(whole(cell.h, 1), 1, ROW_LIMIT),
    x: clamp(whole(cell.x, 0), 0, columns - w),
    y: clamp(whole(cell.y, 0), 0, ROW_LIMIT),
  };
}

export const wholeColumns = (columns: number): number => Math.max(1, whole(columns, 1));

/**
 * Makes any layout safe to draw: whole numbers inside the grid, one cell per id, packed. With `ids`, cells
 * for items that are not there are left out, and an item with no cell gets one at the end.
 */
export function settleLayout(
  layout: DndLayout,
  rules: DndRules,
  ids?: readonly string[] | null,
): DndCell[] {
  const cells = new Map<string, DndCell>();
  const wanted = ids && new Set(ids);
  for (const cell of layout) {
    if (cells.has(cell.id) || (wanted && !wanted.has(cell.id))) continue;
    cells.set(cell.id, clean(cell, rules.columns));
  }
  for (const id of ids ?? []) {
    if (cells.has(id)) continue;
    cells.set(id, { id, x: 0, y: bottomOf([...cells.values()]), w: 1, h: 1 });
  }
  const list = [...cells.values()];
  if (rules.collision === "overlap") return list;
  const order = [...list].sort(rules.pack === "horizontal" ? columnOrder : readingOrder);
  return inOrderOf(list, settle(order, rules));
}

/** Reflows a layout into another number of columns, keeping its reading order. */
export function fitLayout(layout: DndLayout, columns: number): DndCell[] {
  const count = wholeColumns(columns);
  const placed: DndCell[] = [];
  for (const cell of [...layout].sort(readingOrder)) {
    placed.push(firstFit(clean(cell, count), placed, count));
  }
  const places = new Map(placed.map((cell) => [cell.id, cell]));
  return inOrderOf(layout, places);
}

/** The first gap after the last placed cell, so later cells never jump ahead of earlier ones. */
function firstFit(cell: DndCell, placed: DndLayout, columns: number): DndCell {
  const last = placed.at(-1);
  let x = last ? last.x + last.w : 0;
  for (let y = last?.y ?? 0; ; y += 1, x = 0) {
    for (; x + cell.w <= columns; x += 1) {
      const next = { ...cell, x, y };
      if (!placed.some((other) => overlaps(next, other))) return next;
    }
  }
}

/** Whether `other` keeps its turn before the moved cell when both want the same place. */
function goesFirst(other: DndCell, from: DndCell, to: DndCell, across: boolean): boolean {
  if (!(across ? sharesRow(to, other) : sharesColumn(to, other))) return false;
  const [start, size] = across ? [other.x, other.w] : [other.y, other.h];
  const [was, now, length] = across ? [from.x, to.x, to.w] : [from.y, to.y, to.h];
  const middle = start + size / 2;
  // Moving forward, the leading edge has to pass the other cell's middle; otherwise the trailing one does.
  return was + length <= start ? now + length > middle : now >= middle;
}

/** The layout with one cell moved or resized to `to`, or null when the rules do not allow it. */
export function placeCell(
  layout: DndLayout,
  to: DndCell,
  rules: DndRules,
  kind: DndKind,
): DndCell[] | null {
  const from = layout.find((cell) => cell.id === to.id);
  if (!from) return null;
  const others = layout.filter((cell) => cell.id !== to.id);
  const { collision, pack } = rules;

  let next: DndCell[];
  if (collision === "overlap") {
    next = inOrderOf(layout, new Map([[to.id, to]]));
  } else {
    if (others.some((other) => overlaps(to, other) && (collision === "block" || pinned(other)))) {
      return null;
    }
    const across = pack === "horizontal";
    const order = [...others].sort(across ? columnOrder : readingOrder);
    const isBefore = (other: DndCell): boolean => {
      if (pack === "none") return false;
      if (kind === "move") return goesFirst(other, from, to, across);
      return across
        ? sharesRow(from, other) && other.x < from.x
        : sharesColumn(from, other) && other.y < from.y;
    };
    // After the last cell that keeps its turn, so the others stay in order among themselves.
    order.splice(order.map(isBefore).lastIndexOf(true) + 1, 0, to);
    next = inOrderOf(layout, settle(order, rules));
  }

  const { maxRows } = rules;
  if (maxRows !== undefined && bottomOf(next) > Math.max(maxRows, bottomOf(layout))) return null;
  return next;

  // Without packing a cell lands exactly where it is put, so it cannot land on one that will not move.
  function pinned(other: DndCell): boolean {
    return pack === "none" && other.fixed === true;
  }
}

/** Nothing closes gaps, so a cell may be put anywhere. */
const isFree = ({ collision, pack }: DndRules): boolean =>
  pack === "none" || collision === "overlap";

/** The cell at a new column and row, kept inside the grid and at most one place past its last row. */
export function moveCell(
  layout: DndLayout,
  cell: DndCell,
  x: number,
  y: number,
  rules: DndRules,
): DndCell {
  const { columns, maxRows } = rules;
  const others = isFree(rules) ? layout : layout.filter((other) => other.id !== cell.id);
  const lastRow = maxRows === undefined ? bottomOf(others) : Math.max(0, maxRows - cell.h);
  return {
    ...cell,
    x: clamp(whole(x, cell.x), 0, Math.max(0, columns - cell.w)),
    y: clamp(whole(y, cell.y), 0, Math.max(cell.y, lastRow)),
  };
}

/**
 * How far a cell can be drawn from the start-top corner. When packing pulls it back up anyway, drawing it
 * below the grid would only stretch a scroller around it.
 */
export function reachOf(layout: DndLayout, cell: DndCell, rules: DndRules): DndCell {
  const far = moveCell(layout, cell, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, rules);
  return isFree(rules) || rules.pack === "horizontal"
    ? far
    : { ...far, y: Math.max(0, bottomOf(layout) - cell.h) };
}

/** The cell resized from one edge or corner, held to its limits, its ratio and the grid. */
export function sizeCell(
  cell: DndCell,
  edge: DndEdge,
  w: number,
  h: number,
  { columns, maxRows = ROW_LIMIT }: DndRules,
): DndCell {
  const roomX = edge.x < 0 ? cell.x + cell.w : columns - cell.x;
  const roomY = edge.y < 0 ? cell.y + cell.h : maxRows - cell.y;
  const [minW, maxW] = limits(cell.minW, cell.maxW, roomX);
  const [minH, maxH] = limits(cell.minH, cell.maxH, roomY);
  let width = edge.x === 0 ? cell.w : clamp(whole(w, cell.w), minW, maxW);
  let height = edge.y === 0 ? cell.h : clamp(whole(h, cell.h), minH, maxH);
  if (cell.ratio !== undefined && cell.ratio > 0) {
    if (edge.x === 0) width = clamp(Math.round(height * cell.ratio), minW, maxW);
    height = clamp(Math.round(width / cell.ratio), minH, maxH);
  }
  return {
    ...cell,
    w: width,
    h: height,
    x: edge.x < 0 ? cell.x + cell.w - width : cell.x,
    y: edge.y < 0 ? cell.y + cell.h - height : cell.y,
  };
}

function limits(min = 1, max = Number.POSITIVE_INFINITY, room: number): [number, number] {
  const most = Math.max(1, Math.min(max, room));
  return [clamp(min, 1, most), most];
}

/**
 * One arrow key press: the nearest place in that direction that changes something. Packing can undo a
 * one-row move, so it looks further until the cell really goes that way. Null at the edge.
 */
export function stepCell(
  layout: DndLayout,
  current: DndCell,
  axis: "x" | "y",
  by: 1 | -1,
  rules: DndRules,
  kind: DndKind,
): DndCell | null {
  const from = layout.find((cell) => cell.id === current.id);
  if (!from) return null;
  const length = kind === "move" ? axis : axis === "x" ? "w" : "h";
  const edge: DndEdge = axis === "x" ? { x: 1, y: 0 } : { x: 0, y: 1 };
  let previous = current;
  for (let distance = by; Math.abs(distance) <= ROW_LIMIT; distance += by) {
    const to =
      kind === "move"
        ? moveCell(
            layout,
            current,
            current.x + (axis === "x" ? distance : 0),
            current.y + (axis === "y" ? distance : 0),
            rules,
          )
        : sizeCell(current, edge, current.w + distance, current.h + distance, rules);
    // A ratio can round one step away, so a resize gets a second try before it counts as the edge.
    if (samePlace(to, previous) && Math.abs(distance) > 1) return null;
    previous = to;
    const landed = placeCell(layout, to, rules, kind)?.find((cell) => cell.id === current.id);
    if (landed && Math.sign(landed[length] - current[length]) === by) return to;
  }
  return null;
}
