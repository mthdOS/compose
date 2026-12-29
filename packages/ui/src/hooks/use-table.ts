"use client";

import { type ReactNode, useMemo, useState } from "react";
import {
  clampPage,
  countPages,
  filterRows,
  isBlank,
  pageRows,
  readValue,
  selectRows,
  sortRows,
  type TableField,
  type TableFilters,
  type TablePageState,
  type TableSelection,
  type TableSorting,
  type TableVisibility,
  toggleSort,
} from "../lib/table";

export type TableAlign = "start" | "center" | "end";

export interface TableColumn<Row> extends TableField<Row> {
  /** What the column's header shows. Defaults to `label`. */
  header?: ReactNode;
  /** The column's name in plain text, for a menu that shows and hides columns. */
  label: string;
  /** What a cell shows. Defaults to the value as text. */
  cell?: (row: Row) => ReactNode;
  align?: TableAlign;
}

/** The steps the server has already done. The table keeps their state and leaves the rows as they are. */
export interface TableManual {
  sorting?: boolean;
  /** Both the search and the column filters. */
  filtering?: boolean;
  /** `data` holds one page. Pass `rowCount` with the size of the whole set. */
  pagination?: boolean;
}

export interface UseTableOptions<Row> {
  data: readonly Row[];
  /** Keep this array outside the component, or in `useMemo`, so the rows are not worked out again each render. */
  columns: readonly TableColumn<Row>[];
  /** An id that stays with the row when the data is sorted or fetched again. An array index does not. */
  getRowId: (row: Row) => string;
  /** Rows that return `false` cannot be selected. */
  canSelect?: (row: Row) => boolean;
  /** `true` when the server does every step. */
  manual?: boolean | TableManual;
  /** Rows in the whole set, when the server sends one page. */
  rowCount?: number;
  /** The language text is sorted in. Set it when the server renders the table, so both sides agree. */
  locale?: string;

  sorting?: TableSorting;
  defaultSorting?: TableSorting;
  onSortingChange?: (sorting: TableSorting) => void;
  search?: string;
  defaultSearch?: string;
  onSearchChange?: (search: string) => void;
  filters?: TableFilters;
  defaultFilters?: TableFilters;
  onFiltersChange?: (filters: TableFilters) => void;
  selection?: TableSelection;
  defaultSelection?: TableSelection;
  onSelectionChange?: (selection: TableSelection) => void;
  visibility?: TableVisibility;
  defaultVisibility?: TableVisibility;
  onVisibilityChange?: (visibility: TableVisibility) => void;
  /** Without `pagination` or `defaultPagination`, every row is on one page. */
  pagination?: TablePageState;
  defaultPagination?: TablePageState;
  onPaginationChange?: (pagination: TablePageState) => void;
}

/** What a selection checkbox needs. Fits `TableSelectHead` and `TableSelectCell`. */
export interface TableSelectState {
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export interface TableModelRow<Row> {
  id: string;
  data: Row;
  selected: boolean;
  /** Spread on `TableSelectCell`. */
  select: TableSelectState;
}

export interface TableModelColumn<Row> {
  id: string;
  label: string;
  align: TableAlign | undefined;
  visible: boolean;
  /** False for the last visible column, so a table cannot lose all of them. */
  canHide: boolean;
  setVisible: (visible: boolean) => void;
  /** What this column shows for a row. */
  render: (row: Row) => ReactNode;
  /** Spread on `TableHead`. */
  head: {
    align: TableAlign | undefined;
    children: ReactNode;
    sort: "asc" | "desc" | false;
    /** Its place among the sorted columns, from 1, once there are several. */
    sortOrder: number | undefined;
    onSort: ((event: { readonly shiftKey: boolean }) => void) | undefined;
  };
}

export interface TableModel<Row> {
  /** The rows on this page. */
  rows: readonly TableModelRow<Row>[];
  /** The visible columns. */
  columns: readonly TableModelColumn<Row>[];
  allColumns: readonly TableModelColumn<Row>[];
  /** Rows that pass the search and filters, on every page. */
  rowCount: number;

  sorting: TableSorting;
  setSorting: (sorting: TableSorting) => void;
  search: string;
  setSearch: (search: string) => void;
  filters: TableFilters;
  /** Sets one column's filter. `undefined`, `null`, empty text and an empty list all clear it. */
  setFilter: (id: string, value: unknown) => void;
  setFilters: (filters: TableFilters) => void;
  selection: TableSelection;
  setSelection: (selection: TableSelection) => void;
  /** Selected ids on every page. A row that has left `data` drops out, unless the server sends the pages. */
  selectedIds: readonly string[];
  /** The rows on this page. Spread on `TableSelectHead`. */
  selectPage: TableSelectState;
  visibility: TableVisibility;
  setVisibility: (visibility: TableVisibility) => void;
  pagination: TablePageState;
  setPagination: (pagination: TablePageState) => void;
  /** Spread on `TablePagination`. */
  pages: {
    pageIndex: number;
    pageCount: number;
    pageSize: number;
    rowCount: number;
    selectedCount: number;
    onPageChange: (pageIndex: number) => void;
  };
}

const NO_SORTING: TableSorting = [];
const NO_FILTERS: TableFilters = [];
const NONE: TableManual & TableSelection = {};
const EVERY_STEP: TableManual = { filtering: true, pagination: true, sorting: true };
const ONE_PAGE: TablePageState = { pageIndex: 0, pageSize: Infinity };

/** State that the app may hold instead, through `value` and `onChange`. */
function useControllable<Value>(
  value: Value | undefined,
  initial: Value,
  onChange: ((value: Value) => void) | undefined,
): [Value, (value: Value) => void] {
  const [held, setHeld] = useState(initial);
  return [
    value === undefined ? held : value,
    (next) => {
      if (value === undefined) setHeld(next);
      onChange?.(next);
    },
  ];
}

function asText(value: unknown): ReactNode {
  return value === null || value === undefined ? null : String(value);
}

/**
 * The state and rows of a table that sorts, searches, filters, selects, hides columns and has pages. It draws
 * nothing: pass what it returns to the parts in `components/table`.
 */
export function useTable<Row>(options: UseTableOptions<Row>): TableModel<Row> {
  const { data, columns, getRowId, canSelect, locale } = options;
  const manual = options.manual === true ? EVERY_STEP : options.manual || NONE;
  const sorts = !manual.sorting;
  const filtersRows = !manual.filtering;
  const cuts = !manual.pagination;

  const [sorting, changeSorting] = useControllable(
    options.sorting,
    options.defaultSorting ?? NO_SORTING,
    options.onSortingChange,
  );
  const [search, changeSearch] = useControllable(
    options.search,
    options.defaultSearch ?? "",
    options.onSearchChange,
  );
  const [filters, changeFilters] = useControllable(
    options.filters,
    options.defaultFilters ?? NO_FILTERS,
    options.onFiltersChange,
  );
  const [selection, setSelection] = useControllable<TableSelection>(
    options.selection,
    options.defaultSelection ?? NONE,
    options.onSelectionChange,
  );
  const [visibility, setVisibility] = useControllable<TableVisibility>(
    options.visibility,
    options.defaultVisibility ?? NONE,
    options.onVisibilityChange,
  );
  const [asked, setPagination] = useControllable(
    options.pagination,
    options.defaultPagination ?? ONE_PAGE,
    options.onPaginationChange,
  );

  const matching = useMemo(
    () => (filtersRows ? filterRows(data, columns, search, filters) : data),
    [filtersRows, data, columns, search, filters],
  );
  const sorted = useMemo(
    () => (sorts ? sortRows(matching, columns, sorting, locale) : matching),
    [sorts, matching, columns, sorting, locale],
  );
  const rowCount = cuts ? sorted.length : (options.rowCount ?? sorted.length);
  const pagination = clampPage(asked, rowCount);
  const shown = cuts ? pageRows(sorted, pagination) : sorted;

  /** The rows on page 4 of one order are not the ones on page 4 of another, so start again from the first. */
  const toFirstPage = () => {
    if (asked.pageIndex !== 0) setPagination({ ...asked, pageIndex: 0 });
  };
  const setSorting = (next: TableSorting) => {
    changeSorting(next);
    toFirstPage();
  };
  const setSearch = (next: string) => {
    changeSearch(next);
    toFirstPage();
  };
  const setFilters = (next: TableFilters) => {
    changeFilters(next);
    toFirstPage();
  };

  const isOn = (id: string) => selection[id] === true;
  const rows = shown.map((row): TableModelRow<Row> => {
    const id = getRowId(row);
    return {
      data: row,
      id,
      select: {
        checked: isOn(id),
        disabled: canSelect?.(row) === false,
        indeterminate: false,
        onCheckedChange: (checked) => setSelection(selectRows(selection, [id], checked)),
      },
      selected: isOn(id),
    };
  });
  const selectable = rows.filter(({ select }) => !select.disabled);
  const chosen = selectable.filter(({ selected }) => selected).length;

  const selectedIds = useMemo(() => {
    const ids = Object.keys(selection).filter((id) => selection[id] === true);
    if (!cuts || ids.length === 0) return ids;
    const present = new Set(data.map(getRowId));
    return ids.filter((id) => present.has(id));
  }, [selection, cuts, data, getRowId]);

  const isVisible = (id: string) => visibility[id] !== false;
  const visibleCount = columns.filter(({ id }) => isVisible(id)).length;
  const allColumns = columns.map((column): TableModelColumn<Row> => {
    const { id, label, align, cell, header } = column;
    const place = sorting.findIndex((sort) => sort.id === id);
    const direction = sorting[place]?.desc ? "desc" : "asc";
    const visible = isVisible(id);
    return {
      align,
      canHide: !visible || visibleCount > 1,
      head: {
        align,
        children: header ?? label,
        onSort: column.sort
          ? ({ shiftKey }) => setSorting(toggleSort(sorting, id, shiftKey))
          : undefined,
        sort: place === -1 ? false : direction,
        sortOrder: place !== -1 && sorting.length > 1 ? place + 1 : undefined,
      },
      id,
      label,
      render: (row) => (cell ? cell(row) : asText(readValue(column, row))),
      setVisible: (next) => setVisibility({ ...visibility, [id]: next }),
      visible,
    };
  });

  return {
    allColumns,
    columns: allColumns.filter(({ visible }) => visible),
    filters,
    pages: {
      onPageChange: (pageIndex) => setPagination({ ...asked, pageIndex }),
      pageCount: countPages(rowCount, pagination.pageSize),
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      rowCount,
      selectedCount: selectedIds.length,
    },
    pagination,
    rowCount,
    rows,
    search,
    selectedIds,
    selection,
    selectPage: {
      checked: chosen > 0 && chosen === selectable.length,
      disabled: selectable.length === 0,
      indeterminate: chosen > 0 && chosen < selectable.length,
      onCheckedChange: (checked) =>
        setSelection(
          selectRows(
            selection,
            selectable.map(({ id }) => id),
            checked,
          ),
        ),
    },
    setFilter: (id, value) => {
      const others = filters.filter((filter) => filter.id !== id);
      setFilters(isBlank(value) ? others : [...others, { id, value }]);
    },
    setFilters,
    setPagination,
    setSearch,
    setSelection,
    setSorting,
    setVisibility,
    sorting,
    visibility,
  };
}
