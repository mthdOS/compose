/**
 * The engine behind `useTable`: which rows show, and in what order. Pure, with no DOM or React. Rows are
 * filtered, then sorted, then cut into pages, and the array passed in is never changed.
 *
 * The state has the shapes TanStack Table uses, so an app that outgrows this can move there with the state it
 * has saved. The code is Compose's own.
 */

export interface TableSort {
  id: string;
  desc: boolean;
}

/** The first entry sorts the rows, and each one after it settles the ties before it. */
export type TableSorting = readonly TableSort[];

/** Row ids mapped to `true`. */
export type TableSelection = Readonly<Record<string, boolean>>;

/** Column ids mapped to `false` for the hidden ones. A column that isn't listed is visible. */
export type TableVisibility = Readonly<Record<string, boolean>>;

export interface TableFilter {
  id: string;
  value: unknown;
}

export type TableFilters = readonly TableFilter[];

export interface TablePageState {
  /** Counted from 0. */
  pageIndex: number;
  pageSize: number;
}

/** What the engine reads from a column. */
export interface TableField<Row> {
  id: string;
  /** The value to sort, search and filter by. Defaults to the row's own property named `id`. */
  value?: (row: Row) => unknown;
  /** `true` sorts by `value`. A function compares two rows in ascending order. */
  sort?: boolean | ((a: Row, b: Row) => number);
  /** `false` leaves the column out of the search. A function returns the text to search instead of `value`. */
  search?: boolean | ((row: Row) => string);
  /** Whether a row passes this column's filter. */
  filter?: (row: Row, value: unknown) => boolean;
}

export function readValue<Row>(field: TableField<Row>, row: Row): unknown {
  return field.value ? field.value(row) : (row as Record<string, unknown>)[field.id];
}

const collators = new Map<string, Intl.Collator>();

/** Building a collator is slow, so each locale keeps one. `numeric` puts "item 2" before "item 10". */
function collatorFor(locale = ""): Intl.Collator {
  const known = collators.get(locale);
  if (known) return known;
  const collator = new Intl.Collator(locale || undefined, { numeric: true });
  collators.set(locale, collator);
  return collator;
}

/** The value as a number or a string, or null when there is nothing to compare. */
function sortKey(value: unknown): number | bigint | string | null {
  if (value instanceof Date) return sortKey(value.getTime());
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "bigint") return value;
  if (typeof value === "boolean") return Number(value);
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

type SortKey = ReturnType<typeof sortKey>;

function compareKeys(
  a: Exclude<SortKey, null>,
  b: Exclude<SortKey, null>,
  collator: Intl.Collator,
) {
  if (typeof a === "string" && typeof b === "string") return collator.compare(a, b);
  // Numbers go before text, so a column that mixes the two still has one order.
  if (typeof a === "string") return 1;
  if (typeof b === "string") return -1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Rows in order. Ties keep the order they came in, and empty values go last in both directions. */
export function sortRows<Row>(
  rows: readonly Row[],
  fields: readonly TableField<Row>[],
  sorting: TableSorting,
  locale?: string,
): readonly Row[] {
  const rules = sorting.flatMap(({ id, desc }) => {
    const field = fields.find((candidate) => candidate.id === id);
    if (!field?.sort) return [];
    const compare = typeof field.sort === "function" ? field.sort : null;
    return [{ compare, field, sign: desc ? -1 : 1 }];
  });
  if (rules.length === 0) return rows;

  const collator = collatorFor(locale);
  // Each value is read once, not once per comparison.
  const keyed = rows.map((row) => ({
    keys: rules.map(({ compare, field }) => (compare ? null : sortKey(readValue(field, row)))),
    row,
  }));
  keyed.sort((a, b) => {
    for (const [index, { compare, sign }] of rules.entries()) {
      if (compare) {
        const order = compare(a.row, b.row);
        if (order) return order * sign;
        continue;
      }
      const left = a.keys[index] ?? null;
      const right = b.keys[index] ?? null;
      if (left === null || right === null) {
        if (left === right) continue;
        return left === null ? 1 : -1;
      }
      const order = compareKeys(left, right, collator);
      if (order) return order * sign;
    }
    return 0;
  });
  return keyed.map(({ row }) => row);
}

/** Lower case without accents, so "cafe" finds "Café". */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase();

function searchText<Row>(field: TableField<Row>, row: Row): string {
  if (field.search === false) return "";
  if (typeof field.search === "function") return field.search(row);
  const value = readValue(field, row);
  // Dates and objects are left out: their text is not what the cell shows.
  return typeof value === "string" || typeof value === "number" || typeof value === "bigint"
    ? String(value)
    : "";
}

/** A filter value that filters nothing. */
export const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

/** An array passes any value it holds, text passes a value that contains it, and the rest must be equal. */
function passes(value: unknown, filter: unknown): boolean {
  if (Array.isArray(filter)) return filter.includes(value);
  if (typeof filter === "string") return fold(String(value ?? "")).includes(fold(filter));
  return Object.is(value, filter);
}

/** Rows that contain every word of `search`, in any column, and pass every filter. A blank filter is ignored. */
export function filterRows<Row>(
  rows: readonly Row[],
  fields: readonly TableField<Row>[],
  search: string,
  filters: TableFilters,
): readonly Row[] {
  const words = fold(search)
    .split(/\s+/)
    .filter((word) => word !== "");
  const rules = filters.flatMap(({ id, value }) => {
    const field = fields.find((candidate) => candidate.id === id);
    return field && !isBlank(value) ? [{ field, value }] : [];
  });
  if (words.length === 0 && rules.length === 0) return rows;

  return rows.filter((row) => {
    const kept = rules.every(({ field, value }) =>
      field.filter ? field.filter(row, value) : passes(readValue(field, row), value),
    );
    if (!kept || words.length === 0) return kept;
    // A line break between columns, so no word matches across two of them.
    const text = fold(fields.map((field) => searchText(field, row)).join("\n"));
    return words.every((word) => text.includes(word));
  });
}

/** At least 1: a table with no rows still has a page. */
export function countPages(rowCount: number, pageSize: number): number {
  if (!(pageSize > 0)) return 1;
  return Math.max(1, Math.ceil(rowCount / pageSize));
}

/** The nearest page that exists. Filtering or deleting rows can leave the current one past the end. */
export function clampPage(pagination: TablePageState, rowCount: number): TablePageState {
  const last = countPages(rowCount, pagination.pageSize) - 1;
  const pageIndex = Math.max(0, Math.min(last, Math.trunc(pagination.pageIndex) || 0));
  return pageIndex === pagination.pageIndex ? pagination : { ...pagination, pageIndex };
}

export function pageRows<Row>(rows: readonly Row[], pagination: TablePageState): readonly Row[] {
  const { pageIndex, pageSize } = pagination;
  if (!(pageSize > 0) || pageSize >= rows.length) return rows;
  return rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
}

/**
 * The sorting after a press on a column: ascending, then descending, then not sorted. `add` keeps the other
 * columns, and without it this column is the only one left.
 */
export function toggleSort(sorting: TableSorting, id: string, add = false): TableSorting {
  const current = sorting.find((sort) => sort.id === id);
  const next = current?.desc ? null : { desc: current !== undefined, id };
  if (!add) return next ? [next] : [];
  if (!current) return next ? [...sorting, next] : sorting;
  return sorting.flatMap((sort) => {
    if (sort !== current) return [sort];
    return next ? [next] : [];
  });
}

/** The selection with `ids` added or removed. Every other row keeps its state. */
export function selectRows(
  selection: TableSelection,
  ids: readonly string[],
  selected: boolean,
): TableSelection {
  const changed = new Set(ids);
  const kept = Object.entries(selection).filter(([id, on]) => on && !changed.has(id));
  return Object.fromEntries([...kept, ...(selected ? ids.map((id) => [id, true] as const) : [])]);
}
