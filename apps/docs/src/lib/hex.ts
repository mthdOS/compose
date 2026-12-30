/** The geometry and physics of the symbol field: an endless honeycomb that is dragged under a fisheye lens. */

export interface Point {
  x: number;
  y: number;
}

/** A place in the honeycomb. Odd rows sit half a circle to the right. */
export interface Cell {
  col: number;
  row: number;
}

const rowHeight = (spacing: number) => (spacing * Math.sqrt(3)) / 2;
const wrap = (value: number, size: number) => ((value % size) + size) % size;

export const position = ({ col, row }: Cell, spacing: number): Point => ({
  x: (col + wrap(row, 2) / 2) * spacing,
  y: row * rowHeight(spacing),
});

/** The cell whose middle is nearest to `point`. */
export function cellAt(point: Point, spacing: number): Cell {
  let best: Cell = { col: 0, row: 0 };
  let bestDistance = Infinity;
  const middle = Math.round(point.y / rowHeight(spacing));
  for (const row of [middle - 1, middle, middle + 1]) {
    const col = Math.round(point.x / spacing - wrap(row, 2) / 2);
    const { x, y } = position({ col, row }, spacing);
    const distance = (x - point.x) ** 2 + (y - point.y) ** 2;
    if (distance < bestDistance) {
      best = { col, row };
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * A block of `count` places that repeats in every direction. It returns which of them is in a cell. The first is in
 * the cell at the origin, and the rest follow outwards from it.
 */
export function tile(count: number): (cell: Cell) => number {
  const columns = Math.max(1, Math.round(Math.sqrt(count * 0.866)));
  // Rows alternate, so the block repeats only every two.
  const rows = Math.max(2, Math.ceil(count / columns / 2) * 2);
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const col = (index % columns) - Math.floor(columns / 2);
    const row = Math.floor(index / columns) - rows / 2;
    const { x, y } = position({ col, row }, 1);
    return { col, row, distance: Math.round(Math.hypot(x, y) * 1000), angle: Math.atan2(y, x) };
  }).sort((a, b) => a.distance - b.distance || a.angle - b.angle);

  const grid = new Int32Array(columns * rows);
  for (const [order, { col, row }] of cells.entries()) {
    grid[wrap(row, rows) * columns + wrap(col, columns)] = order % count;
  }
  return ({ col, row }) => grid[wrap(row, rows) * columns + wrap(col, columns)]!;
}

/** Every cell that can show in a view of `halfWidth` by `halfHeight` around `centre`. */
export function visible(
  centre: Point,
  halfWidth: number,
  halfHeight: number,
  spacing: number,
): Cell[] {
  const cells: Cell[] = [];
  const height = rowHeight(spacing);
  const last = Math.ceil((centre.y + halfHeight) / height);
  for (let row = Math.floor((centre.y - halfHeight) / height); row <= last; row++) {
    const end = Math.ceil((centre.x + halfWidth) / spacing);
    for (let col = Math.floor((centre.x - halfWidth) / spacing) - 1; col <= end; col++) {
      cells.push({ col, row });
    }
  }
  return cells;
}

/**
 * How a circle looks at `x`, `y` from the middle of a `halfWidth` by `halfHeight` view. Circles in the middle are
 * whole. Towards the edge they shrink, fade and draw together, so the field reads as the face of a ball.
 */
export function lens(x: number, y: number, halfWidth: number, halfHeight: number) {
  const distance = Math.hypot(x / halfWidth, y / halfHeight);
  const t = Math.min(1, Math.max(0, (distance - 0.4) / 0.75));
  const eased = t * t * (3 - 2 * t);
  const pull = 1 - 0.14 * t * t;
  return { x: x * pull, y: y * pull, scale: 1 - 0.78 * eased, alpha: 1 - 0.9 * t * t };
}

/** Resistance past a limit: the further past, the less it follows, as a scroll view does. */
export const rubberband = (past: number, dimension: number) =>
  (past * dimension * 0.55) / (dimension + 0.55 * past);

/** How much further a flick at `velocity` pixels a second would coast, decelerating like a scroll view. */
export const project = (velocity: number) => (velocity / 1000) * (0.998 / (1 - 0.998));

/**
 * A critically damped spring, `seconds` after it left `from` at `velocity` for `to`. `response` is how quickly it
 * gets there, in seconds. Reading it at any time gives the position and velocity to carry into the next one.
 */
export function spring(
  from: number,
  to: number,
  velocity: number,
  response: number,
  seconds: number,
) {
  const omega = (2 * Math.PI) / response;
  const a = from - to;
  const b = velocity + omega * a;
  const decay = Math.exp(-omega * seconds);
  return {
    value: to + (a + b * seconds) * decay,
    velocity: (b - omega * (a + b * seconds)) * decay,
  };
}
