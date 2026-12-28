/* oxlint-disable react-doctor/only-export-components, react-doctor/no-multi-comp */
"use client";

import { GripVerticalIcon } from "@compose/symbols/unicode";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import {
  createContext,
  use,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type DndActive,
  type DndControls,
  type DndNews,
  type DndPress,
  useDnd,
} from "../hooks/use-dnd";
import {
  type DndCell,
  type DndCollision,
  type DndEdge,
  type DndKind,
  type DndLayout,
  type DndPack,
  type DndRules,
  wholeColumns,
} from "../lib/dnd";
import { cn } from "../lib/utils";
import { Button, type ButtonProps } from "./button";

export { useDndColumns } from "../hooks/use-dnd";
export {
  type DndCell,
  type DndCollision,
  type DndKind,
  type DndLayout,
  type DndPack,
  fitLayout,
} from "../lib/dnd";

/** What starts a move: a `DndHandle`, a press anywhere on the item, or nothing. */
export type DndDrag = "handle" | "surface" | "none";

/** Which edges resize: the end-bottom corner, that corner with its two edges, every edge, or none. */
export type DndResize = "corner" | "edges" | "all" | "none";

/** The words assistive technology hears. Replace any of them to translate or reword. */
export interface DndLabels {
  move: (label: string) => string;
  resize: (label: string) => string;
  /** How to use a handle, read after its name. */
  help: string;
  lifted: (label: string, kind: DndKind, cell: DndCell) => string;
  stepped: (label: string, kind: DndKind, cell: DndCell) => string;
  dropped: (label: string, kind: DndKind, cell: DndCell) => string;
  cancelled: (label: string, kind: DndKind, cell: DndCell) => string;
  /** An arrow key was pressed with nowhere left to go. */
  edge: (label: string, kind: DndKind) => string;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const describe = (kind: DndKind, { x, y, w, h }: DndCell) =>
  kind === "move"
    ? `column ${x + 1}, row ${y + 1}`
    : `${plural(w, "column")} by ${plural(h, "row")}`;

const LABELS: DndLabels = {
  cancelled: (label, kind, cell) =>
    `Cancelled. ${label} is back ${kind === "move" ? "at" : "to"} ${describe(kind, cell)}.`,
  dropped: (label, kind, cell) =>
    kind === "move"
      ? `${label} dropped at ${describe(kind, cell)}.`
      : `${label} is now ${describe(kind, cell)}.`,
  edge: (label, kind) => `${label} can't ${kind === "move" ? "move" : "resize"} further that way.`,
  help: "Press Enter to pick up, the arrow keys to change, Enter to drop and Escape to cancel.",
  lifted: (label, kind, cell) =>
    kind === "move"
      ? `${label} picked up at ${describe(kind, cell)}.`
      : `Resizing ${label}, ${describe(kind, cell)}.`,
  move: (label) => `Move ${label}`,
  resize: (label) => `Resize ${label}`,
  stepped: (_label, kind, cell) =>
    `${describe(kind, cell)}.`.replace(/^./, (letter) => letter.toUpperCase()),
};

/** Row height and gap are in rem, so the grid grows with the reader's text size. */
export const dndVariants = cva(
  "group/dnd relative isolate m-0 grid list-none gap-(--dnd-gap) p-0 [reading-flow:grid-rows] auto-rows-(--dnd-row) data-dragging:cursor-grabbing data-dragging:select-none",
  {
    defaultVariants: { size: "default" },
    variants: {
      size: {
        sm: "[--dnd-gap:--spacing(2)] [--dnd-row:--spacing(12)]",
        default: "[--dnd-gap:--spacing(3)] [--dnd-row:--spacing(18)]",
        lg: "[--dnd-gap:--spacing(4)] [--dnd-row:--spacing(26)]",
      },
    },
  },
);

export const dndItemVariants = cva(
  "size-full min-w-0 overflow-hidden rounded-2xl transition-shadow duration-(--duration-control) ease-out-quint group-data-held/dnd-item:shadow-popup",
  {
    defaultVariants: { variant: "card" },
    variants: {
      variant: {
        card: "border border-transparent bg-card text-card-foreground shadow-card not-dark:bg-clip-padding",
        outline: "border border-(--rule) bg-background text-foreground",
        /** No surface of its own, for content that brings one. */
        ghost: "",
      },
    },
  },
);

const place = ({ x, y, w, h }: DndCell): React.CSSProperties => ({
  gridColumn: `${x + 1} / span ${w}`,
  gridRow: `${y + 1} / span ${h}`,
});

interface GridValue {
  active: DndActive | null;
  controls: DndControls;
  drag: DndDrag;
  drawn: ReadonlyMap<string, DndCell>;
  helpId: string;
  labels: DndLabels;
  names: React.RefObject<Map<string, string>>;
  resize: DndResize;
}

const GridContext = createContext<GridValue | null>(null);
const ItemContext = createContext<{ id: string; label: string; canMove: boolean } | null>(null);

function useGrid(part: string): GridValue {
  const grid = use(GridContext);
  if (!grid) throw new Error(`${part} must be inside Dnd.`);
  return grid;
}

export interface DndProps
  extends
    Omit<React.ComponentProps<"div">, "aria-label" | "aria-labelledby" | "onChange">,
    VariantProps<typeof dndVariants> {
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** How many columns the grid has. For a number that follows the width, see `useDndColumns`. */
  columns?: number;
  layout?: DndLayout;
  defaultLayout?: DndLayout;
  /** Called with the whole layout once an item is dropped somewhere new. */
  onLayoutChange?: (layout: DndCell[], change: { id: string; kind: DndKind }) => void;
  drag?: DndDrag;
  resize?: DndResize;
  pack?: DndPack;
  collision?: DndCollision;
  /** Refuses any change that would need more rows than this. */
  maxRows?: number;
  labels?: Partial<DndLabels>;
}

const EMPTY: DndLayout = [];

export function Dnd({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  className,
  collision = "push",
  columns: columnsProp = 12,
  defaultLayout = EMPTY,
  drag = "handle",
  labels: labelsProp,
  layout: layoutProp,
  maxRows,
  onLayoutChange,
  pack = "vertical",
  resize = "corner",
  size,
  ...props
}: DndProps): React.ReactElement {
  const [ownLayout, setOwnLayout] = useState(defaultLayout);
  const [message, setMessage] = useState("");
  const names = useRef(new Map<string, string>());
  const helpId = useId();
  const labels = useMemo(() => ({ ...LABELS, ...labelsProp }), [labelsProp]);
  const columns = wholeColumns(columnsProp);
  const rules = useMemo<DndRules>(
    () => ({ collision, columns, maxRows, pack }),
    [collision, columns, maxRows, pack],
  );

  const onNews = useCallback(
    (news: DndNews) => {
      const name = names.current.get(news.id) ?? news.id;
      if (news.type === "edge") setMessage(labels.edge(name, news.kind));
      else setMessage(labels[SPOKEN[news.type]](name, news.kind, news.cell));
    },
    [labels],
  );

  const { active, controls, drawn, grid, landed, placeholder } = useDnd({
    layout: layoutProp ?? ownLayout,
    onChange: (next, change) => {
      if (layoutProp === undefined) setOwnLayout(next);
      onLayoutChange?.(next, change);
    },
    onNews,
    rules,
  });

  const value = useMemo<GridValue>(
    () => ({ active, controls, drag, drawn, helpId, labels, names, resize }),
    [active, controls, drag, drawn, helpId, labels, resize],
  );

  return (
    <GridContext value={value}>
      <div className={cn("relative w-full", className)} data-slot="dnd" {...props}>
        <ul
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={dndVariants({ size })}
          data-dragging={active && active.mode !== "keys" ? "" : undefined}
          data-slot="dnd-grid"
          ref={grid}
          // Safari drops the list role from a list without markers.
          // oxlint-disable-next-line jsx-a11y/no-redundant-roles
          role="list"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {children}
          {landed ? (
            <li
              aria-hidden
              className="pointer-events-none -z-1 m-0 rounded-2xl border border-muted-foreground border-dashed bg-muted"
              data-slot="dnd-placeholder"
              ref={placeholder}
              style={place(landed)}
            />
          ) : null}
        </ul>
        <span className="sr-only" role="status">
          {message}
        </span>
        <span hidden id={helpId}>
          {labels.help}
        </span>
      </div>
    </GridContext>
  );
}

const SPOKEN = {
  cancel: "cancelled",
  drop: "dropped",
  lift: "lifted",
  step: "stepped",
} as const;

export interface DndItemProps
  extends Omit<React.ComponentProps<"li">, "id">, VariantProps<typeof dndItemVariants> {
  /** Matches a cell in the layout. */
  id: string;
  /** What the item is called, for its handles and announcements. */
  label: string;
  /** Overrides the grid's `drag` for this item. */
  drag?: DndDrag;
  /** Overrides the grid's `resize` for this item. */
  resize?: DndResize;
}

/** Pressing one of these uses it instead of dragging the item around it. */
const CONTROLS =
  "a, button, input, select, textarea, label, summary, video, audio, [contenteditable], [role=button], [role=slider], [data-dnd-ignore]";

const MOVE = { x: -1, y: -1 } as const;

export function DndItem({
  children,
  className,
  drag: dragProp,
  id,
  label,
  onPointerDown,
  resize: resizeProp,
  style,
  variant,
  ...props
}: DndItemProps): React.ReactElement {
  const grid = useGrid("DndItem");
  const { active, controls, drawn, names } = grid;
  const { register, press } = controls;
  const ref = useRef<HTMLLIElement>(null);
  const cell = drawn.get(id);
  const isFixed = cell?.fixed === true;
  const drag = isFixed ? "none" : (dragProp ?? grid.drag);
  const resize = isFixed ? "none" : (resizeProp ?? grid.resize);
  const held = active?.id === id ? active : null;

  useLayoutEffect(() => (ref.current ? register(id, ref.current) : undefined), [id, register]);
  useLayoutEffect(() => {
    const list = names.current;
    list.set(id, label);
    return () => {
      list.delete(id);
    };
  }, [id, label, names]);

  const item = useMemo(() => ({ canMove: drag !== "none", id, label }), [drag, id, label]);

  return (
    <ItemContext value={item}>
      <li
        className={cn(
          "group/dnd-item relative m-0 min-h-0 min-w-0 data-held:z-(--layer-raised)",
          drag === "surface" &&
            "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none] group-data-dragging/dnd:cursor-grabbing",
        )}
        data-held={held ? held.mode : undefined}
        data-slot="dnd-item"
        onPointerDown={(event) => {
          onPointerDown?.(event);
          if (drag !== "surface" || event.defaultPrevented) return;
          const target = event.target as Element;
          // Not from a popup that React nests here, nor from an item of a grid inside this one.
          if (target.closest("[data-slot=dnd-item]") !== event.currentTarget) return;
          const control = target.closest(CONTROLS);
          if (control && event.currentTarget.contains(control)) return;
          press(event, { edge: MOVE, id, kind: "move", longPress: true });
        }}
        ref={ref}
        style={{ ...style, ...(cell ? place(cell) : undefined) }}
        {...props}
      >
        {drag === "surface" ? <SurfaceHandle /> : null}
        <div className={cn(dndItemVariants({ variant }), className)} data-slot="dnd-surface">
          {children}
        </div>
        {resize === "none" ? null : <Resizers resize={resize} />}
        {held && held.mode !== "drag" ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-foreground"
            data-slot="dnd-outline"
          />
        ) : null}
      </li>
    </ItemContext>
  );
}

function useHandle(part: string, press: Omit<DndPress, "id">) {
  const { active, controls, helpId, labels } = useGrid(part);
  const item = use(ItemContext);
  if (!item) throw new Error(`${part} must be inside DndItem.`);
  const { id, label } = item;
  const what: DndPress = { ...press, id };
  return {
    item,
    props: {
      "aria-describedby": helpId,
      "aria-label": press.kind === "move" ? labels.move(label) : labels.resize(label),
      "aria-pressed": active?.id === id && active.kind === press.kind && active.mode !== "drag",
      onBlur: (event: React.FocusEvent<HTMLElement>) => {
        // Switching windows blurs the handle too, but leaves it the active element.
        if (document.activeElement !== event.currentTarget) controls.release(id);
      },
      onClick: (event: React.MouseEvent<HTMLElement>) => controls.toggle(event, what),
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => controls.press(event, what),
    },
  };
}

/** The button that moves its item: drag it, click it and click a place, or use the keyboard. */
export function DndHandle({
  className,
  children,
  size = "icon-xs",
  variant = "ghost-muted",
  ...props
}: Omit<ButtonProps, "render">): React.ReactElement | null {
  const { item, props: handle } = useHandle("DndHandle", { edge: MOVE, kind: "move" });
  if (!item.canMove) return null;
  return (
    <Button
      className={cn(
        "cursor-grab touch-none group-data-dragging/dnd:cursor-grabbing not-disabled:active:scale-100",
        className,
      )}
      data-slot="dnd-handle"
      size={size}
      variant={variant}
      {...handle}
      {...props}
    >
      {children ?? <GripVerticalIcon />}
    </Button>
  );
}

/** Keyboard access for an item that is dragged by its surface. It covers the item but takes no presses. */
function SurfaceHandle(): React.ReactElement {
  const { props } = useHandle("DndItem", { edge: MOVE, kind: "move" });
  return (
    <button
      className="pointer-events-none absolute inset-0 rounded-2xl outline-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring"
      data-slot="dnd-surface-handle"
      type="button"
      {...props}
    />
  );
}

const EDGES: Record<Exclude<DndResize, "none" | "corner">, readonly DndEdge[]> = {
  all: [
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: -1, y: 1 },
  ],
  edges: [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ],
};

const cursorOf = ({ x, y }: DndEdge): string => {
  if (x === 0) return "cursor-ns-resize";
  if (y === 0) return "cursor-ew-resize";
  return x === y
    ? "cursor-nwse-resize rtl:cursor-nesw-resize"
    : "cursor-nesw-resize rtl:cursor-nwse-resize";
};

function Resizers({ resize }: { resize: Exclude<DndResize, "none"> }): React.ReactElement {
  const { controls } = useGrid("DndItem");
  const corner = { x: 1, y: 1 } as const;
  const { item, props } = useHandle("DndItem", { edge: corner, kind: "resize" });
  return (
    <>
      {resize === "corner"
        ? null
        : EDGES[resize].map((edge) => (
            // The corner button does the same job for the keyboard and for a click.
            <span
              aria-hidden
              className={cn(
                "absolute touch-none",
                cursorOf(edge),
                // Reaches halfway into the gap, so it never covers the neighbour's own edge.
                edge.x === 0 && "inset-x-3 h-[calc(var(--dnd-gap)/2+--spacing(1.5))]",
                edge.y === 0 && "inset-y-3 w-[calc(var(--dnd-gap)/2+--spacing(1.5))]",
                edge.x !== 0 && edge.y !== 0 && "size-5",
                edge.y < 0 && "-top-[calc(var(--dnd-gap)/2)]",
                edge.y > 0 && "-bottom-[calc(var(--dnd-gap)/2)]",
                edge.x < 0 && "-start-[calc(var(--dnd-gap)/2)]",
                edge.x > 0 && "-end-[calc(var(--dnd-gap)/2)]",
              )}
              data-slot="dnd-edge"
              key={`${edge.x},${edge.y}`}
              onPointerDown={(event) =>
                controls.press(event, { edge, id: item.id, kind: "resize" })
              }
            />
          ))}
      <button
        className={cn(
          "absolute end-0 bottom-0 grid size-6 touch-none place-items-end rounded-md p-2 text-muted-foreground outline-none transition-colors duration-(--duration-control) ease-out-quint hover:text-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring aria-pressed:text-foreground pointer-coarse:h-[min(--spacing(11),50%)] pointer-coarse:w-[min(--spacing(11),50%)]",
          cursorOf(corner),
        )}
        data-slot="dnd-resize"
        type="button"
        {...props}
      >
        <span className="size-2 rounded-ee-(--corner-xs) border-current border-e-[calc(var(--stroke-width)*1.5)] border-b-[calc(var(--stroke-width)*1.5)]" />
      </button>
    </>
  );
}
