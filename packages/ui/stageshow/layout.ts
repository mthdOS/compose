/**
 * Fits the bento to the viewport exactly. Given the window size it picks a fine grid, gives the Compose
 * tile the middle, gives every primitive a box in proportion to what it holds (a badge a small one, a
 * calendar a large one), and spends any spare cells growing the primitives that benefit, so the page
 * needs no scrolling and has no holes. Boxes stay close to golden rectangles. When the window is too
 * small for every primitive to stay legible it falls back to a scrolling grid with the same centred hero.
 */

export interface Span {
  w: number;
  h: number;
}

export interface Placement extends Span {
  col: number;
  row: number;
}

/** What a primitive needs: its smallest box, and the larger boxes it may grow into when there is room. */
export interface TileSpec {
  base: Span;
  ladder: readonly Span[];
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

const PHI = (1 + Math.sqrt(5)) / 2;
const MIN_CELL_W = 100;
const MIN_CELL_H = 62;
const MAX_COLS = 22;
const MAX_ROWS = 16;
const HERO_AREA = { min: 4, max: 20 };
const ATTEMPTS = 120;

/** A small deterministic generator, so a given window always gets the same layout for one page load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * First-fit placement in the given order: each tile takes the first free position in row-major order.
 * Returns placements indexed like `spans`, or null when a tile does not fit inside `rows` (pass
 * Infinity to grow).
 */
function pack(
  cols: number,
  rows: number,
  hero: Placement,
  spans: readonly Span[],
  order: readonly number[],
): { tiles: Placement[]; rows: number } | null {
  const taken: boolean[][] = [];
  const row = (r: number) => (taken[r] ??= Array.from({ length: cols }, () => false));
  const free = (c: number, r: number, s: Span): boolean => {
    for (let y = r; y < r + s.h; y++) for (let x = c; x < c + s.w; x++) if (row(y)[x]) return false;
    return true;
  };
  const fill = (c: number, r: number, s: Span) => {
    for (let y = r; y < r + s.h; y++) for (let x = c; x < c + s.w; x++) row(y)[x] = true;
  };

  fill(hero.col - 1, hero.row - 1, hero);
  let used = hero.row - 1 + hero.h;
  const tiles = Array.from({ length: spans.length }, () => undefined as unknown as Placement);
  for (const index of order) {
    const raw = spans[index]!;
    const span = { w: Math.min(raw.w, cols), h: raw.h };
    let placed = false;
    for (let r = 0; r + span.h <= rows && !placed; r++) {
      for (let c = 0; c + span.w <= cols && !placed; c++) {
        if (!free(c, r, span)) continue;
        fill(c, r, span);
        tiles[index] = { col: c + 1, row: r + 1, ...span };
        used = Math.max(used, r + span.h);
        placed = true;
      }
    }
    if (!placed) return null;
  }
  return { tiles, rows: Number.isFinite(rows) ? rows : used };
}

const area = (s: Span): number => s.w * s.h;
const total = (spans: readonly Span[]): number => spans.reduce((sum, s) => sum + area(s), 0);

/** Hero boxes that can sit dead centre (same parity as the grid on each axis), nearest golden first. */
function heroCandidates(cols: number, rows: number, cellW: number, cellH: number): Span[] {
  const out: { span: Span; score: number }[] = [];
  for (let w = 2; w <= Math.min(cols, 8); w++) {
    if ((cols - w) % 2 !== 0) continue;
    for (let h = 1; h <= Math.min(rows, 6); h++) {
      if ((rows - h) % 2 !== 0) continue;
      if (w * h < HERO_AREA.min || w * h > HERO_AREA.max) continue;
      const score = Math.abs(Math.log((w * cellW) / (h * cellH) / PHI));
      if (score < 0.6) out.push({ span: { w, h }, score });
    }
  }
  return out.sort((a, b) => a.score - b.score).map((c) => c.span);
}

/**
 * Deals the spare cells out at random: tiles climb their ladders until exactly `slack` cells are used,
 * then are placed in a random order that favours the larger ones, which keeps the fill hole-free
 * without sorting the layout by size. Retries until a deal packs.
 */
function deal(
  cols: number,
  rows: number,
  hero: Placement,
  specs: readonly TileSpec[],
  slack: number,
  random: () => number,
): Placement[] | null {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const spans = specs.map((s) => s.base);
    const rung = specs.map(() => -1);
    let left = slack;
    const indices = specs.map((_, i) => i);
    const climb = [...indices].sort(() => random() - 0.5);
    let grew = true;
    while (left > 0 && grew) {
      grew = false;
      for (const i of climb) {
        const next = specs[i]!.ladder[rung[i]! + 1];
        if (!next) continue;
        const grow = area(next) - area(spans[i]!);
        if (grow <= 0 || grow > left || random() < 0.35) continue;
        spans[i] = next;
        rung[i]! += 1;
        left -= grow;
        grew = true;
        if (left === 0) break;
      }
    }
    if (left !== 0) continue;
    const order = [...indices].sort(
      (a, b) => -area(spans[a]!) * (0.4 + random()) + area(spans[b]!) * (0.4 + random()),
    );
    const packed = pack(cols, rows, hero, spans, order);
    if (packed) return packed.tiles;
  }
  return null;
}

export function planBento(
  width: number,
  height: number,
  specs: readonly TileSpec[],
  seed: number,
): Plan {
  const gap = Math.round(Math.min(8, Math.max(4, width * 0.004)));
  const baseArea = total(specs.map((s) => s.base));
  const capacity = specs.reduce((sum, s) => {
    const top = s.ladder.at(-1);
    return sum + (top ? Math.max(0, area(top) - area(s.base)) : 0);
  }, 0);

  const grids: { cols: number; rows: number; cellW: number; cellH: number; score: number }[] = [];
  for (let cols = 3; cols <= MAX_COLS; cols++) {
    for (let rows = 3; rows <= MAX_ROWS; rows++) {
      const cellW = (width - gap * (cols + 1)) / cols;
      const cellH = (height - gap * (rows + 1)) / rows;
      if (cellW < MIN_CELL_W || cellH < MIN_CELL_H) continue;
      const cells = cols * rows;
      if (cells < baseArea + HERO_AREA.min || cells > baseArea + HERO_AREA.max + capacity) continue;
      grids.push({ cols, rows, cellW, cellH, score: Math.abs(Math.log(cellW / cellH / PHI)) });
    }
  }
  grids.sort((a, b) => a.score - b.score);

  for (const grid of grids) {
    const { cols, rows, cellW, cellH } = grid;
    for (const span of heroCandidates(cols, rows, cellW, cellH)) {
      const slack = cols * rows - baseArea - area(span);
      if (slack < 0 || slack > capacity) continue;
      const hero: Placement = {
        col: (cols - span.w) / 2 + 1,
        row: (rows - span.h) / 2 + 1,
        ...span,
      };
      const tiles = deal(cols, rows, hero, specs, slack, mulberry32(seed + cols * 31 + rows));
      if (!tiles) continue;
      return {
        cols,
        rows,
        gap,
        pad: Math.round(Math.min(18, Math.max(8, cellW * 0.07))),
        fits: true,
        hero,
        tiles,
      };
    }
  }

  // Too small for every primitive at a legible size: keep the width, let the page grow downward.
  const cols = Math.max(1, Math.min(8, Math.floor((width - gap) / (MIN_CELL_W + gap))));
  const heroW = cols < 3 ? cols : cols % 2 === 0 ? 2 : 3;
  const hero: Placement = {
    col: (cols - heroW) / 2 + 1,
    row: Math.floor(Math.ceil(baseArea / cols) / 2) + 1,
    w: heroW,
    h: 2,
  };
  const bases = specs.map((s) => s.base);
  const packed = pack(
    cols,
    Infinity,
    hero,
    bases,
    bases.map((_, i) => i),
  )!;
  return { cols, rows: packed.rows, gap, pad: 12, fits: false, hero, tiles: packed.tiles };
}
