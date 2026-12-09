/**
 * Fits the bento to the viewport exactly. Given the window size it picks a grid, gives the Compose tile
 * the middle, spends any spare cells widening or lengthening tiles that fill their space, and places
 * every tile explicitly, so the page needs no scrolling and has no holes. When the window is too small
 * for every primitive to stay legible, it falls back to a scrolling grid with the same centred hero.
 */

export interface Span {
  w: number;
  h: number;
}

export interface Placement extends Span {
  col: number;
  row: number;
}

export interface Plan {
  cols: number;
  rows: number;
  gap: number;
  pad: number;
  /** True when the grid fills the viewport exactly; false when the window is too small and the page scrolls. */
  fits: boolean;
  hero: Placement;
  tiles: Placement[];
}

/** A tile that gains cells when the grid has spare ones, in order of preference. */
export interface Upgrade {
  index: number;
  to: Span;
}

const MIN_CELL_W = 132;
const MIN_CELL_H = 92;
/** Cells are a little wider than tall, like the controls they hold. */
const TARGET_ASPECT = 1.2;
const MAX_COLS = 14;
const MAX_ROWS = 12;

/** The middle of an axis: the hero's start line when it has the same parity as the axis, so the gaps match. */
const centred = (total: number, size: number): number => (total - size) / 2 + 1;

/**
 * Dense first-fit placement, as CSS grid auto-placement does it: each tile takes the first free position
 * in row-major order. Returns null when a tile does not fit inside `rows` (pass Infinity to grow).
 */
function pack(
  cols: number,
  rows: number,
  hero: Placement,
  spans: readonly Span[],
): { tiles: Placement[]; rows: number } | null {
  const taken: boolean[][] = [];
  const row = (r: number) => (taken[r] ??= Array.from({ length: cols }, () => false));
  const free = (c: number, r: number, s: Span): boolean => {
    for (let y = r; y < r + s.h; y++)
      for (let x = c; x < c + s.w; x++) if (x >= cols || row(y)[x]) return false;
    return true;
  };
  const fill = (c: number, r: number, s: Span) => {
    for (let y = r; y < r + s.h; y++) for (let x = c; x < c + s.w; x++) row(y)[x] = true;
  };

  fill(hero.col - 1, hero.row - 1, hero);
  let used = hero.row - 1 + hero.h;
  const tiles: Placement[] = [];
  for (const span of spans) {
    let placed = false;
    for (let r = 0; r < rows && !placed; r++) {
      for (let c = 0; c + span.w <= cols && !placed; c++) {
        if (r + span.h > rows || !free(c, r, span)) continue;
        fill(c, r, span);
        tiles.push({ col: c + 1, row: r + 1, ...span });
        used = Math.max(used, r + span.h);
        placed = true;
      }
    }
    if (!placed) return null;
  }
  return { tiles, rows: Number.isFinite(rows) ? rows : used };
}

const area = (spans: readonly Span[]): number => spans.reduce((sum, s) => sum + s.w * s.h, 0);

function heroSpan(cols: number, rows: number, cellH: number): Span {
  const w = cols < 3 ? cols : cols % 2 === 0 ? 2 : 3;
  const h = rows % 2 === 0 ? 2 : cellH >= 140 ? 1 : 3;
  return { w, h };
}

export function planBento(
  width: number,
  height: number,
  base: readonly Span[],
  upgrades: readonly Upgrade[],
): Plan {
  const gap = Math.round(Math.min(8, Math.max(4, width * 0.004)));
  const baseArea = area(base);

  let best: { score: number; plan: Plan } | null = null;
  for (let cols = 2; cols <= MAX_COLS; cols++) {
    for (let rows = 2; rows <= MAX_ROWS; rows++) {
      const cellW = (width - gap * (cols + 1)) / cols;
      const cellH = (height - gap * (rows + 1)) / rows;
      if (cellW < MIN_CELL_W || cellH < MIN_CELL_H) continue;

      const span = heroSpan(cols, rows, cellH);
      const slack = cols * rows - baseArea - span.w * span.h;
      if (slack < 0) continue;
      const hero: Placement = {
        col: centred(cols, span.w),
        row: centred(rows, span.h),
        ...span,
      };

      // Spend the spare cells on upgrades, keeping only those that still pack.
      const spans = base.map((s) => ({ ...s }));
      let left = slack;
      for (const up of upgrades) {
        const grow = up.to.w * up.to.h - spans[up.index]!.w * spans[up.index]!.h;
        if (grow <= 0 || grow > left) continue;
        const before = spans[up.index]!;
        spans[up.index] = up.to;
        if (pack(cols, rows, hero, spans)) left -= grow;
        else spans[up.index] = before;
      }
      if (left !== 0) continue;
      const packed = pack(cols, rows, hero, spans);
      if (!packed) continue;

      const score = Math.abs(Math.log(cellW / cellH / TARGET_ASPECT));
      if (!best || score < best.score) {
        best = {
          score,
          plan: {
            cols,
            rows,
            gap,
            pad: Math.round(Math.min(20, Math.max(8, cellW * 0.07))),
            fits: true,
            hero,
            tiles: packed.tiles,
          },
        };
      }
    }
  }
  if (best) return best.plan;

  // Too small for every primitive at a legible size: keep the width, let the page grow downward.
  const cols = Math.max(1, Math.min(8, Math.floor((width - gap) / (MIN_CELL_W + gap))));
  const estimate = Math.ceil(baseArea / cols) + 1;
  const span = heroSpan(cols, 1, 0);
  const hero: Placement = {
    col: centred(cols, span.w),
    row: Math.floor(estimate / 2) + 1,
    w: span.w,
    h: 1,
  };
  const packed = pack(cols, Infinity, hero, base)!;
  return {
    cols,
    rows: packed.rows,
    gap,
    pad: 12,
    fits: false,
    hero,
    tiles: packed.tiles,
  };
}
