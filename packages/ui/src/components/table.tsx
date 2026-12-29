"use client";

import type * as React from "react";
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
} from "@compose/symbols/unicode";
import type { TableAlign } from "../hooks/use-table";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Empty } from "./empty";
import { Pagination, PaginationContent, PaginationItem } from "./pagination";
import { ScrollBar } from "./scroll-area";
import { Skeleton } from "./skeleton";

export type TableVariant = "default" | "card";
export { useTable } from "../hooks/use-table";
export type {
  TableAlign,
  TableColumn,
  TableManual,
  TableModel,
  TableModelColumn,
  TableModelRow,
  TableSelectState,
  UseTableOptions,
} from "../hooks/use-table";
export type {
  TableFilter,
  TableFilters,
  TablePageState,
  TableSelection,
  TableSort,
  TableSorting,
  TableVisibility,
} from "../lib/table";

const alignClass = {
  center: "text-center",
  end: "text-end",
  start: "text-start",
} as const satisfies Record<TableAlign, string>;

export function Table({
  className,
  containerClassName,
  scroll = true,
  stickyHeader = false,
  variant = "default",
  ...props
}: React.ComponentProps<"table"> & {
  variant?: TableVariant;
  /** Classes for the box around the table. A height limit such as `max-h-96` makes the rows scroll. */
  containerClassName?: string;
  /** `false` drops the scroll area, so a sticky header sticks to the page. The table must fit its parent. */
  scroll?: boolean;
  /** Keeps the header in view while the rows scroll. */
  stickyHeader?: boolean;
}): React.ReactElement {
  const table = (
    <table
      className={cn(
        "w-full caption-bottom border-separate border-spacing-0 text-sm tabular-nums",
        className,
      )}
      data-slot="table"
      {...props}
    />
  );
  const container = {
    className: cn("group/table relative w-full", containerClassName),
    "data-slot": "table-container",
    "data-sticky": stickyHeader ? "" : undefined,
    "data-variant": variant,
  };
  if (!scroll) return <div {...container}>{table}</div>;
  return (
    <ScrollAreaPrimitive.Root {...container}>
      <ScrollAreaPrimitive.Viewport
        className={cn(
          "max-h-[inherit] w-full rounded-[inherit] outline-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring focus-visible:ring-inset data-has-overflow-x:overscroll-x-contain data-has-overflow-y:overscroll-y-contain",
          // So a focused row does not stop under the header.
          stickyHeader && "scroll-pt-(--control-lg) pointer-coarse:scroll-pt-(--touch-target-min)",
        )}
      >
        {table}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" track="none" />
      <ScrollBar className="!mx-1.5 !mt-px !mb-0" orientation="horizontal" track="none" />
    </ScrollAreaPrimitive.Root>
  );
}

// The lines of the header, body and footer are in `:where`, so a border class on one cell wins over them.
export function TableHeader({
  className,
  ...props
}: React.ComponentProps<"thead">): React.ReactElement {
  return (
    <thead
      className={cn(
        "[:where(&>tr>*)]:border-b [:where(&>tr>*)]:border-border in-data-[variant=card]:*:[tr]:*:border-b-0 in-data-sticky:*:[tr]:*:sticky in-data-sticky:*:[tr]:*:top-0 in-data-sticky:*:[tr]:*:z-(--layer-raised) in-data-sticky:*:[tr]:*:bg-background",
        className,
      )}
      data-slot="table-header"
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.ComponentProps<"tbody">): React.ReactElement {
  return (
    <tbody
      className={cn(
        "[:where(&>tr:not(:last-child)>*)]:border-b [:where(&>tr>*)]:border-border in-data-[variant=card]:*:[tr]:*:border-b in-data-[variant=card]:*:[tr]:*:bg-card in-data-[variant=card]:*:[tr]:first:*:first:rounded-ss-xl in-data-[variant=card]:*:[tr]:*:first:border-s in-data-[variant=card]:*:[tr]:first:*:border-t in-data-[variant=card]:*:[tr]:last:*:last:rounded-ee-xl in-data-[variant=card]:*:[tr]:*:last:border-e in-data-[variant=card]:*:[tr]:first:*:last:rounded-se-xl in-data-[variant=card]:*:[tr]:last:*:first:rounded-es-xl",
        "*:[tr]:not-data-placeholder:hover:bg-(--shade-5) in-data-[variant=card]:*:[tr]:not-data-placeholder:hover:*:bg-[color-mix(in_srgb,var(--shade-5),var(--shade-10))]",
        // A line at the start as well as the fill, which is too faint to be the only sign. A border, because
        // forced colors remove a background.
        "*:data-[state=selected]:bg-(--shade-10)! in-data-[variant=card]:*:data-[state=selected]:*:bg-(--shade-10)! *:data-[state=selected]:*:first:relative *:data-[state=selected]:*:first:before:absolute *:data-[state=selected]:*:first:before:inset-y-2 *:data-[state=selected]:*:first:before:start-0 *:data-[state=selected]:*:first:before:border-s-2 *:data-[state=selected]:*:first:before:border-primary",
        className,
      )}
      data-slot="table-body"
      {...props}
    />
  );
}

export function TableFooter({
  className,
  ...props
}: React.ComponentProps<"tfoot">): React.ReactElement {
  return (
    <tfoot
      className={cn(
        "font-medium not-in-data-[variant=card]:*:[tr]:*:bg-card [:where([data-slot=table-container]:not([data-variant=card])_&>tr:first-child>*)]:border-t [:where(&>tr>*)]:border-border",
        className,
      )}
      data-slot="table-footer"
      {...props}
    />
  );
}

export function TableRow({
  selected,
  ...props
}: React.ComponentProps<"tr"> & {
  /** Marks the row. The same as `data-state="selected"`. */
  selected?: boolean;
}): React.ReactElement {
  return <tr data-slot="table-row" data-state={selected ? "selected" : undefined} {...props} />;
}

/** The space beside a cell's text. In a card the outer cells give up the width of the card's edge. */
const cellInset =
  "[--cell-inset:--spacing(2.5)] px-(--cell-inset) in-data-[variant=card]:in-data-[slot=table-body]:first:ps-[calc(var(--cell-inset)-var(--stroke-width))] in-data-[variant=card]:in-data-[slot=table-body]:last:pe-[calc(var(--cell-inset)-var(--stroke-width))]";
const checkboxCell = "has-[[role=checkbox]]:w-px";

/** Room for a label on one side and the sort arrow on the other, across the whole cell. */
const sortButton =
  "flex min-h-(--control-lg) w-full cursor-pointer items-center gap-1 px-2.5 text-inherit outline-none transition-colors duration-(--duration-control) ease-out-quint hover:text-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring focus-visible:ring-inset active:bg-(--shade-10) pointer-coarse:min-h-(--touch-target-min)";

export interface TableHeadProps extends Omit<React.ComponentProps<"th">, "align"> {
  align?: TableAlign;
  /** How the rows are sorted by this column, if they are. */
  sort?: "asc" | "desc" | false;
  /** Its place among several sorted columns, from 1. */
  sortOrder?: number;
  /** Makes the header a button that sorts. */
  onSort?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

function SortIcon({ sort }: { sort: "asc" | "desc" | false }): React.ReactElement {
  if (sort === "asc") return <ArrowUpIcon />;
  if (sort === "desc") return <ArrowDownIcon />;
  return <ChevronsUpDownIcon className="text-muted-subtle" />;
}

export function TableHead({
  align = "start",
  children,
  className,
  onSort,
  sort = false,
  sortOrder,
  ...props
}: TableHeadProps): React.ReactElement {
  const sorted = sort === "asc" ? "ascending" : "descending";
  const arrow = (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center text-xs [&_svg]:size-4 [&_svg]:[font-weight:var(--icon-weight)]"
    >
      <SortIcon sort={sort} />
      {sortOrder}
    </span>
  );
  return (
    <th
      aria-sort={sort ? sorted : undefined}
      className={cn(
        "h-(--control-lg) whitespace-nowrap align-middle font-medium text-muted-foreground leading-5",
        alignClass[align],
        onSort ? "p-0" : cellInset,
        sort && "text-foreground",
        checkboxCell,
        className,
      )}
      data-slot="table-head"
      {...props}
    >
      {onSort ? (
        <button
          className={cn(
            sortButton,
            align === "center" && "justify-center",
            align === "end" && "justify-end",
          )}
          data-slot="table-sort"
          onClick={onSort}
          onMouseDown={(event) => {
            // Shift adds a column to the sorting. Without this it also selects the text up to here.
            if (event.shiftKey) event.preventDefault();
          }}
          type="button"
        >
          {/* Before the label at the end, so the label still lines up with the numbers under it. */}
          {align === "end" && arrow}
          {children}
          {align !== "end" && arrow}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function TableCell({
  align = "start",
  className,
  ...props
}: Omit<React.ComponentProps<"td">, "align"> & { align?: TableAlign }): React.ReactElement {
  return (
    <td
      className={cn(
        "whitespace-nowrap py-2.5 align-middle leading-5",
        cellInset,
        alignClass[align],
        checkboxCell,
        className,
      )}
      data-slot="table-cell"
      {...props}
    />
  );
}

type SelectProps = Pick<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "indeterminate" | "disabled" | "onCheckedChange"
> & {
  /** What the checkbox selects, for people who cannot see the row: "Select invoice 2041". */
  label: string;
  className?: string;
};

/**
 * A 36 by 40px target around a 16px box. On a touch screen the box makes its own, and the cell makes room. The
 * drawn edge keeps the box visible on a hovered row, whose fill is close to its own.
 */
const selectBox =
  "flex not-data-checked:border-(--shade-70)! pointer-fine:after:absolute pointer-fine:after:-inset-x-2.5 pointer-fine:after:-inset-y-3";
const selectCell =
  "pointer-coarse:h-(--touch-target-min) pointer-coarse:[--cell-inset:--spacing(4)]";

/** The checkbox above the others. It shows a dash while only some rows are selected. */
export function TableSelectHead({ className, label, ...props }: SelectProps): React.ReactElement {
  return (
    <TableHead className={cn(selectCell, className)}>
      <Checkbox aria-label={label} className={selectBox} {...props} />
    </TableHead>
  );
}

export function TableSelectCell({ className, label, ...props }: SelectProps): React.ReactElement {
  return (
    <TableCell className={cn(selectCell, className)}>
      <Checkbox aria-label={label} className={selectBox} {...props} />
    </TableCell>
  );
}

/** One row that says why there are no others. Put it in `TableBody`. */
export function TableEmpty({
  children,
  className,
  colSpan,
  ...props
}: Omit<React.ComponentProps<"td">, "align">): React.ReactElement {
  return (
    <TableRow data-placeholder="">
      <TableCell
        className={cn("whitespace-normal p-0", className)}
        colSpan={colSpan}
        data-slot="table-empty"
        {...props}
      >
        {/* Stays in view when the columns are wider than the screen. */}
        <Empty className="sticky inset-x-0 mx-auto w-fit text-muted-foreground" size="sm">
          {children}
        </Empty>
      </TableCell>
    </TableRow>
  );
}

const SKELETON_WIDTHS = ["w-3/4", "w-1/2", "w-2/3", "w-5/6"];

/** Rows that hold the table's shape until the data comes. */
export function TableLoading({
  columns,
  label = "Loading",
  rows = 3,
}: {
  /** How many columns the table has, with the one for checkboxes. */
  columns: number;
  rows?: number;
  /** Read out in place of the rows. */
  label?: string;
}): React.ReactElement {
  return (
    <>
      {Array.from({ length: rows }, (_row, row) => (
        <TableRow aria-hidden={row > 0 || undefined} data-placeholder="" key={row}>
          {Array.from({ length: columns }, (_column, column) => (
            <TableCell key={column}>
              {row === 0 && column === 0 && <span className="sr-only">{label}</span>}
              <span className="flex h-5 items-center">
                <Skeleton
                  className={cn(
                    "h-3 min-w-8",
                    SKELETON_WIDTHS[(row + column) % SKELETON_WIDTHS.length],
                  )}
                />
              </span>
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">): React.ReactElement {
  return (
    <caption
      className={cn("in-data-[variant=card]:my-4 mt-4 text-muted-foreground text-sm", className)}
      data-slot="table-caption"
      {...props}
    />
  );
}

export interface TablePaginationLabels {
  /** The name of the navigation. */
  pages: string;
  previous: string;
  next: string;
  /** Which rows show. Read out when it changes, so it also reports how many a search found. */
  range: (from: number, to: number, rowCount: number) => string;
  /** How many rows are selected, on every page. */
  selected: (count: number) => string;
}

const PAGINATION_LABELS: TablePaginationLabels = {
  next: "Next",
  pages: "Table pages",
  previous: "Previous",
  range: (from, to, rowCount) => (rowCount === 0 ? "No rows" : `${from}–${to} of ${rowCount}`),
  selected: (count) => `${count} selected`,
};

export interface TablePaginationProps extends React.ComponentProps<"div"> {
  /** Counted from 0. */
  pageIndex: number;
  pageCount: number;
  pageSize: number;
  rowCount: number;
  /** Shown beside the range when it is not 0. */
  selectedCount?: number;
  onPageChange: (pageIndex: number) => void;
  labels?: Partial<TablePaginationLabels>;
}

/** Which rows show, and the buttons to the pages before and after. */
export function TablePagination({
  className,
  labels: labelsProp,
  onPageChange,
  pageCount,
  pageIndex,
  pageSize,
  rowCount,
  selectedCount = 0,
  ...props
}: TablePaginationProps): React.ReactElement {
  const labels = { ...PAGINATION_LABELS, ...labelsProp };
  const from = pageIndex * (Number.isFinite(pageSize) ? pageSize : 0);
  // Not `disabled` at the ends: the button would lose focus under the person pressing it.
  const step = (by: -1 | 1) => {
    const target = pageIndex + by;
    const stops = target < 0 || target >= pageCount;
    return {
      "aria-disabled": stops || undefined,
      className:
        "aria-disabled:cursor-default aria-disabled:opacity-(--opacity-disabled) max-sm:aspect-square max-sm:px-0",
      onClick: () => {
        if (!stops) onPageChange(target);
      },
      size: "sm",
      variant: "ghost",
    } as const;
  };
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 px-2.5 py-2 text-muted-foreground text-sm tabular-nums",
        className,
      )}
      data-slot="table-pagination"
      {...props}
    >
      {/* `dir`, so an English label still reads "1–5 of 7" on a right-to-left page. */}
      <span dir="auto" role="status">
        {labels.range(from + 1, Math.min(rowCount, from + pageSize), rowCount)}
        {selectedCount > 0 && ` · ${labels.selected(selectedCount)}`}
      </span>
      <Pagination aria-label={labels.pages} className="mx-0 -me-2.5 w-auto shrink-0">
        {/* On a small screen the arrows stand alone, far enough apart for a finger. */}
        <PaginationContent className="pointer-coarse:max-sm:gap-4">
          <PaginationItem>
            <Button {...step(-1)}>
              <ChevronLeftIcon className="rtl:rotate-180" />
              <span className="max-sm:sr-only">{labels.previous}</span>
            </Button>
          </PaginationItem>
          <PaginationItem>
            <Button {...step(1)}>
              <span className="max-sm:sr-only">{labels.next}</span>
              <ChevronRightIcon className="rtl:rotate-180" />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
