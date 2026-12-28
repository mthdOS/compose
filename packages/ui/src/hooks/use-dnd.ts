"use client";

import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type DndCell,
  type DndEdge,
  type DndKind,
  type DndLayout,
  type DndRules,
  moveCell,
  placeCell,
  reachOf,
  sameLayout,
  samePlace,
  settleLayout,
  sizeCell,
  stepCell,
  wholeColumns,
} from "../lib/dnd";
import { rubberBand } from "../lib/scrubber";

/** Travel before a press counts as a drag, in pixels: a finger is less steady than a mouse. */
const SLOP = { mouse: 3, touch: 8 } as const;
/** How long a finger rests on an item before it lifts, so a swipe across it still scrolls the page. */
const LONG_PRESS_MS = 250;
const SCROLL_ZONE = 56;
/** Pixels per millisecond with the pointer right at the edge. */
const SCROLL_SPEED = 1;
/** The longest time one frame scrolls for, in milliseconds, so a page that froze does not jump when it is back. */
const SCROLL_FRAME_MAX = 100;

/**
 * How the item is held: `drag` with the button down, `carry` after a click, until the next one, and `keys`
 * from the keyboard.
 */
export type DndMode = "drag" | "carry" | "keys";

export interface DndActive {
  id: string;
  kind: DndKind;
  mode: DndMode;
  /** Where the item is headed, before packing. */
  target: DndCell;
}

export type DndNews =
  | { type: "lift" | "step" | "drop" | "cancel"; id: string; kind: DndKind; cell: DndCell }
  | { type: "edge"; id: string; kind: DndKind };

interface Point {
  x: number;
  y: number;
}

interface Session {
  id: string;
  kind: DndKind;
  edge: DndEdge;
  mode: DndMode;
  target: DndCell;
  /** The pointer, in client pixels. */
  point: Point;
  origin: Point;
  /** From the corner or edge being held to the pointer, in grid pixels. */
  grab: Point;
  /** Ends every listener of the gesture. */
  listeners: AbortController;
  /** Ends the pointer's listeners alone, when the keyboard takes over. */
  pointer: AbortController;
  frame: number;
  time: number;
}

/** The grid as the browser laid it out, so the CSS stays the only place that sizes it. */
interface Metrics {
  /** Client position of the first cell's start-top corner. */
  origin: Point;
  /** From one column or row to the next. */
  step: Point;
  gap: Point;
  /** -1 in a right-to-left grid, where x runs from the right. */
  sign: 1 | -1;
  /** Client pixels per layout pixel, when an ancestor is scaled. */
  scale: number;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const pixels = (value: string): number => Number.parseFloat(value) || 0;

/** Reads a CSS time token, which a minifier may have turned from `200ms` into `.2s`. */
const milliseconds = (value: string): number =>
  pixels(value) * (value.trim().endsWith("ms") ? 1 : 1000);

function measure(grid: HTMLElement): Metrics {
  const style = getComputedStyle(grid);
  const rect = grid.getBoundingClientRect();
  const scale = rect.width / grid.offsetWidth || 1;
  const sign = style.direction === "rtl" ? -1 : 1;
  const gap = { x: pixels(style.columnGap), y: pixels(style.rowGap) };
  return {
    gap,
    scale,
    sign,
    origin: {
      x:
        sign === 1
          ? rect.left + (pixels(style.borderLeftWidth) + pixels(style.paddingLeft)) * scale
          : rect.right - (pixels(style.borderRightWidth) + pixels(style.paddingRight)) * scale,
      y: rect.top + (pixels(style.borderTopWidth) + pixels(style.paddingTop)) * scale,
    },
    step: {
      x: pixels(style.gridTemplateColumns) + gap.x,
      y: pixels(style.gridAutoRows) + gap.y,
    },
  };
}

const boxOf = ({ step, gap }: Metrics, cell: DndCell): Box => ({
  height: cell.h * step.y - gap.y,
  left: cell.x * step.x,
  top: cell.y * step.y,
  width: cell.w * step.x - gap.x,
});

const toGrid = ({ origin, scale, sign }: Metrics, point: Point): Point => ({
  x: ((point.x - origin.x) / scale) * sign,
  y: (point.y - origin.y) / scale,
});

/** Follows the pointer exactly inside the limits, and pulls back harder the further past them it goes. */
function band(value: number, min: number, max: number): number {
  if (value < min) return min + rubberBand(value - min);
  return value > max ? max + rubberBand(value - max) : value;
}

function shift(element: HTMLElement): Point {
  const [x = "", y = ""] = getComputedStyle(element).translate.split(" ");
  return { x: pixels(x), y: pixels(y) };
}

function scrollerOf(element: HTMLElement): Element {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body || parent === document.documentElement) break;
    const { overflowY } = getComputedStyle(parent);
    if (/auto|scroll/.test(overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return document.scrollingElement ?? document.documentElement;
}

/** Scrolls when the pointer nears an edge the grid runs past. Returns whether anything moved. */
function scrollNearEdge(grid: HTMLElement, { point, origin }: Session, elapsed: number): boolean {
  const scroller = scrollerOf(grid);
  const isPage = scroller === document.scrollingElement;
  const view = isPage ? { bottom: window.innerHeight, top: 0 } : scroller.getBoundingClientRect();
  const rect = grid.getBoundingClientRect();
  const above = view.top + SCROLL_ZONE - point.y;
  const below = point.y - (view.bottom - SCROLL_ZONE);
  let depth = 0;
  // Only towards the edge the pointer went to, so picking an item up beside one does not scroll.
  if (above > 0 && point.y < origin.y && rect.top < view.top) depth = -above;
  if (below > 0 && point.y > origin.y && rect.bottom > view.bottom) depth = below;
  if (depth === 0) return false;
  const before = scroller.scrollTop;
  const distance = Math.min(1, Math.abs(depth) / SCROLL_ZONE) * SCROLL_SPEED * elapsed;
  // At least a pixel, since a scroller may round less than that down to nothing.
  scroller.scrollBy({ behavior: "instant", top: Math.sign(depth) * Math.max(1, distance) });
  return scroller.scrollTop !== before;
}

/** Keeps the click that ends a drag from pressing whatever is under the pointer. */
function swallowClick(isDown: boolean): void {
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const finish = () => setTimeout(() => listeners.abort());
  window.addEventListener("click", stop, options);
  window.addEventListener("pointerdown", () => listeners.abort(), options);
  if (!isDown) {
    finish();
    return;
  }
  window.addEventListener("pointerup", finish, options);
  window.addEventListener("pointercancel", finish, options);
}

export interface UseDndOptions {
  layout: DndLayout;
  rules: DndRules;
  onChange: (layout: DndCell[], change: { id: string; kind: DndKind }) => void;
  onNews: (news: DndNews) => void;
}

export interface DndPress {
  id: string;
  kind: DndKind;
  edge: DndEdge;
  /** A finger has to rest first, because the page scrolls from here too. */
  longPress?: boolean;
}

export interface DndControls {
  register: (id: string, element: HTMLElement) => () => void;
  press: (event: React.PointerEvent<HTMLElement>, press: DndPress) => void;
  /** A click on a handle: picks the item up, or puts it down. */
  toggle: (event: React.MouseEvent<HTMLElement>, press: DndPress) => void;
  /** Focus left the handle. */
  release: (id: string) => void;
}

/** Pointer, keyboard and motion for `Dnd`. */
export function useDnd({ layout, rules, onChange, onNews }: UseDndOptions) {
  const grid = useRef<HTMLUListElement>(null);
  const placeholder = useRef<HTMLLIElement>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  const session = useRef<Session | null>(null);
  const [ids, setIds] = useState<readonly string[] | null>(null);
  const [active, setActive] = useState<DndActive | null>(null);

  const { columns, maxRows, pack, collision } = rules;
  const base = useMemo(
    () => settleLayout(layout, { collision, columns, maxRows, pack }, ids),
    [layout, ids, columns, maxRows, pack, collision],
  );
  const preview = useMemo(
    () =>
      active && placeCell(base, active.target, { collision, columns, maxRows, pack }, active.kind),
    [active, base, columns, maxRows, pack, collision],
  );

  const latest = useRef({ base, onChange, onNews, rules });
  useLayoutEffect(() => {
    latest.current = { base, onChange, onNews, rules };
  });

  // The place aimed at belongs to the old number of columns and may not exist in the new one, so the item starts
  // again from its own cell. A pointer aims it again straight after; the arrow keys carry on from there.
  useLayoutEffect(() => {
    const held = session.current;
    const cell = held && latest.current.base.find((item) => item.id === held.id);
    if (!held || !cell) return;
    held.target = cell;
    setActive((state) => state && { ...state, target: cell });
  }, [columns]);

  /** Where the held item lands right now. */
  const landing = useCallback((held: Session): DndCell => {
    const { base: cells, rules: current } = latest.current;
    const placed = placeCell(cells, held.target, current, held.kind);
    return placed?.find((cell) => cell.id === held.id) ?? held.target;
  }, []);

  const aim = useCallback((held: Session, target: DndCell) => {
    if (samePlace(target, held.target)) return;
    const { base: cells, rules: current } = latest.current;
    // A place the rules refuse keeps the last one they allowed.
    if (!placeCell(cells, target, current, held.kind)) return;
    held.target = target;
    setActive((state) => state && { ...state, target });
  }, []);

  /** Draws the held item under the pointer, and aims it at the cell it is nearest to. */
  const paint = useCallback(() => {
    const held = session.current;
    const element = held && elements.current.get(held.id);
    const { base: cells, rules: current } = latest.current;
    const cell = held && cells.find((item) => item.id === held.id);
    if (!grid.current || !held || !element || !cell || held.mode === "keys") return;
    const metrics = measure(grid.current);
    const { step, gap, sign } = metrics;
    if (step.x <= 0 || step.y <= 0) return;
    const pointer = toGrid(metrics, held.point);
    const box = boxOf(metrics, cell);
    const end = { x: pointer.x - held.grab.x, y: pointer.y - held.grab.y };

    if (held.kind === "move") {
      const far = boxOf(metrics, reachOf(cells, cell, current));
      const x = band(end.x, 0, far.left) - box.left;
      const y = band(end.y, 0, far.top) - box.top;
      element.style.translate = `${x * sign}px ${y}px`;
      aim(held, moveCell(cells, cell, end.x / step.x, end.y / step.y, current));
      return;
    }

    const { edge } = held;
    const pulled = {
      height: edge.y < 0 ? box.top + box.height - end.y : end.y - box.top,
      width: edge.x < 0 ? box.left + box.width - end.x : end.x - box.left,
    };
    const units = {
      h: (pulled.height + gap.y) / step.y,
      w: (pulled.width + gap.x) / step.x,
    };
    const least = boxOf(metrics, sizeCell(cell, edge, 0, 0, current));
    const most = boxOf(metrics, sizeCell(cell, edge, 1e6, 1e6, current));
    const follows = cell.ratio !== undefined && cell.ratio > 0;
    if (cell.ratio !== undefined && follows) {
      if (edge.x === 0) pulled.width = units.h * cell.ratio * step.x - gap.x;
      else pulled.height = (units.w / cell.ratio) * step.y - gap.y;
    }
    const width =
      edge.x === 0 && !follows ? box.width : band(pulled.width, least.width, most.width);
    const height =
      edge.y === 0 && !follows ? box.height : band(pulled.height, least.height, most.height);
    element.style.width = `${Math.max(0, width)}px`;
    element.style.height = `${Math.max(0, height)}px`;
    element.style.translate = `${edge.x < 0 ? (box.width - width) * sign : 0}px ${
      edge.y < 0 ? box.height - height : 0
    }px`;
    aim(held, sizeCell(cell, edge, units.w, units.h, current));
  }, [aim]);

  const schedule = useCallback(() => {
    const held = session.current;
    if (!held || held.frame) return;
    const run = (now: number) => {
      held.frame = 0;
      if (session.current !== held || !grid.current) return;
      const elapsed = held.time ? Math.min(SCROLL_FRAME_MAX, now - held.time) : 16;
      const scrolled = held.mode === "drag" && scrollNearEdge(grid.current, held, elapsed);
      held.time = scrolled ? now : 0;
      paint();
      if (scrolled) held.frame = requestAnimationFrame(run);
    };
    held.frame = requestAnimationFrame(run);
  }, [paint]);

  const finish = useCallback((commit: boolean) => {
    const held = session.current;
    if (!held) return;
    session.current = null;
    held.listeners.abort();
    held.pointer.abort();
    cancelAnimationFrame(held.frame);
    setActive(null);
    const { base: cells, rules: current, onChange: change, onNews: tell } = latest.current;
    const { id, kind } = held;
    const next = commit ? placeCell(cells, held.target, current, kind) : null;
    const cell = (next ?? cells).find((item) => item.id === id);
    if (cell) tell({ cell, id, kind, type: commit ? "drop" : "cancel" });
    if (next && !sameLayout(next, cells)) change(next, { id, kind });
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const held = session.current;
      if (!held || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        event.preventDefault();
        // The Escape belongs to the gesture, not to a dialog around the grid.
        event.stopPropagation();
        if (held.mode === "drag") swallowClick(true);
        finish(false);
        return;
      }
      // A held Enter repeats its click, which would pick the item up and drop it in turn.
      if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
      const across = event.key === "ArrowLeft" || event.key === "ArrowRight";
      if (held.mode === "drag" || !(across || event.key === "ArrowUp" || event.key === "ArrowDown"))
        return;
      event.preventDefault();
      event.stopPropagation();
      const { base: cells, rules: current, onNews: tell } = latest.current;
      const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
      const isRtl = grid.current !== null && getComputedStyle(grid.current).direction === "rtl";
      const by = forward !== (across && isRtl) ? 1 : -1;
      const step = stepCell(cells, landing(held), across ? "x" : "y", by, current, held.kind);
      if (held.mode === "carry") {
        held.pointer.abort();
        held.mode = "keys";
        setActive((state) => state && { ...state, mode: "keys" });
      }
      if (!step) {
        tell({ id: held.id, kind: held.kind, type: "edge" });
        return;
      }
      aim(held, step);
      tell({ cell: landing(held), id: held.id, kind: held.kind, type: "step" });
    },
    [aim, finish, landing],
  );

  const lift = useCallback(
    ({ id, kind, edge }: DndPress, mode: DndMode, origin: Point): Session | null => {
      const element = elements.current.get(id);
      const cell = latest.current.base.find((item) => item.id === id);
      if (!grid.current || !element || !cell || cell.fixed || session.current) return null;
      const metrics = measure(grid.current);
      const pointer = toGrid(metrics, origin);
      // Where it is on screen, which is not its cell yet if it was caught while still settling.
      const rect = element.getBoundingClientRect();
      const [start, end] = metrics.sign === 1 ? [rect.left, rect.right] : [rect.right, rect.left];
      const held = toGrid(metrics, {
        x: edge.x > 0 ? end : start,
        y: edge.y > 0 ? rect.bottom : rect.top,
      });
      const next: Session = {
        edge,
        frame: 0,
        grab: { x: pointer.x - held.x, y: pointer.y - held.y },
        id,
        kind,
        listeners: new AbortController(),
        mode,
        origin,
        point: origin,
        pointer: new AbortController(),
        target: cell,
        time: 0,
      };
      session.current = next;
      setActive({ id, kind, mode, target: cell });
      window.addEventListener("keydown", onKeyDown, {
        capture: true,
        signal: next.listeners.signal,
      });
      latest.current.onNews({ cell, id, kind, type: "lift" });
      return next;
    },
    [onKeyDown],
  );

  const pressed = useRef<{ type: string; listeners: AbortController | null }>({
    listeners: null,
    type: "mouse",
  });

  const press = useCallback(
    (event: React.PointerEvent<HTMLElement>, what: DndPress) => {
      if (session.current || event.button !== 0 || !event.isPrimary) return;
      const { pointerId, pointerType } = event;
      const isTouch = pointerType === "touch";
      const origin = { x: event.clientX, y: event.clientY };
      pressed.current.listeners?.abort();
      const listeners = new AbortController();
      pressed.current = { listeners, type: pointerType };
      const { signal } = listeners;
      let held: Session | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const start = (point: Point) => {
        clearTimeout(timer);
        held = lift(what, "drag", origin);
        if (!held) {
          listeners.abort();
          return;
        }
        held.point = point;
        held.pointer.signal.addEventListener("abort", () => listeners.abort());
        try {
          // The grid outlives the item, and holding the pointer keeps events coming over an iframe.
          grid.current?.setPointerCapture(pointerId);
        } catch {
          // The pointer is already gone; its cancel event ends the drag.
        }
        schedule();
      };

      signal.addEventListener("abort", () => clearTimeout(timer));
      window.addEventListener(
        "pointermove",
        (move) => {
          if (move.pointerId !== pointerId) return;
          const point = { x: move.clientX, y: move.clientY };
          if (held) {
            // The button came up where the page could not see it.
            if (!isTouch && move.buttons === 0) {
              finish(true);
              return;
            }
            held.point = point;
            schedule();
            return;
          }
          const far = Math.hypot(point.x - origin.x, point.y - origin.y);
          if (far < (isTouch ? SLOP.touch : SLOP.mouse)) return;
          if (isTouch && what.longPress) listeners.abort();
          else start(point);
        },
        { signal },
      );
      window.addEventListener(
        "pointerup",
        (up) => {
          if (up.pointerId !== pointerId) return;
          if (held) {
            held.point = { x: up.clientX, y: up.clientY };
            // The last move may still be waiting for its frame.
            paint();
            swallowClick(false);
            finish(true);
          }
          listeners.abort();
        },
        { signal },
      );
      window.addEventListener(
        "pointercancel",
        (cancel) => {
          if (cancel.pointerId !== pointerId) return;
          if (held) finish(false);
          listeners.abort();
        },
        { signal },
      );
      window.addEventListener("scroll", schedule, { capture: true, passive: true, signal });
      // Neither text selection nor a dragged image or link may take the gesture over.
      for (const type of ["selectstart", "dragstart"] as const) {
        window.addEventListener(type, (other) => other.preventDefault(), { signal });
      }
      if (!isTouch) return;
      window.addEventListener("contextmenu", (menu) => menu.preventDefault(), { signal });
      if (what.longPress) timer = setTimeout(() => start(origin), LONG_PRESS_MS);
    },
    [finish, lift, paint, schedule],
  );

  const toggle = useCallback(
    (event: React.MouseEvent<HTMLElement>, what: DndPress) => {
      if (session.current) {
        finish(true);
        return;
      }
      // Safari leaves a clicked button unfocused, and the arrow keys need it.
      event.currentTarget.focus();
      // A click made by the keyboard has no pointer behind it.
      const origin = { x: event.clientX, y: event.clientY };
      const held = lift(what, event.detail === 0 ? "keys" : "carry", origin);
      if (!held || held.mode === "keys") return;

      const { signal } = held.pointer;
      const stop = (other: Event) => other.stopPropagation();
      window.addEventListener(
        "pointermove",
        (move) => {
          if (move.pointerType === "touch") return;
          held.point = { x: move.clientX, y: move.clientY };
          schedule();
        },
        { signal },
      );
      window.addEventListener("scroll", schedule, { capture: true, passive: true, signal });
      // The next click only puts the item down: it neither moves focus nor presses what it lands on.
      window.addEventListener("pointerdown", stop, { capture: true, signal });
      window.addEventListener(
        "mousedown",
        (down) => {
          down.preventDefault();
          down.stopPropagation();
        },
        { capture: true, signal },
      );
      window.addEventListener(
        "click",
        (click) => {
          click.preventDefault();
          click.stopPropagation();
          const rect = grid.current?.getBoundingClientRect();
          const isInside =
            rect !== undefined &&
            click.clientX >= rect.left &&
            click.clientX <= rect.right &&
            click.clientY >= rect.top &&
            click.clientY <= rect.bottom;
          if (click.detail > 0 && isInside) {
            held.point = { x: click.clientX, y: click.clientY };
            paint();
          }
          finish(true);
        },
        { capture: true, signal },
      );
    },
    [finish, lift, paint, schedule],
  );

  const release = useCallback(
    (id: string) => {
      const held = session.current;
      if (held?.id === id && held.mode !== "drag") finish(true);
    },
    [finish],
  );

  const register = useCallback(
    (id: string, element: HTMLElement) => {
      elements.current.set(id, element);
      setIds((list) => (list?.includes(id) ? list : [...(list ?? []), id]));
      return () => {
        if (elements.current.get(id) !== element) return;
        elements.current.delete(id);
        setIds((list) => list?.filter((other) => other !== id) ?? null);
        if (session.current?.id === id) finish(false);
      };
    },
    [finish],
  );

  useEffect(
    () => () => {
      pressed.current.listeners?.abort();
      const held = session.current;
      session.current = null;
      held?.listeners.abort();
      held?.pointer.abort();
      if (held) cancelAnimationFrame(held.frame);
    },
    [],
  );

  useEffect(() => {
    const element = grid.current;
    if (!element) return;
    // Not passive, and here before the touch starts: Safari ignores one added once a finger is down.
    const hold = (event: TouchEvent) => {
      if (session.current?.mode === "drag" && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", hold, { passive: false });
    return () => element.removeEventListener("touchmove", hold);
  }, []);

  // A held item stays in its own cell and is drawn away from it; the placeholder shows where it lands.
  const drawn = useMemo(() => {
    const cells = new Map((preview ?? base).map((cell) => [cell.id, cell]));
    const held = active && active.mode !== "keys" && base.find((cell) => cell.id === active.id);
    if (held) cells.set(held.id, held);
    return cells;
  }, [active, base, preview]);
  const landed = preview?.find((cell) => cell.id === active?.id) ?? null;

  useGlide({ columns, drawn, elements, grid, paint, session });

  const mode = active?.mode;
  useLayoutEffect(() => {
    // The placeholder does not glide, so it is already where the item is going.
    if (mode === "keys") placeholder.current?.scrollIntoView?.({ block: "nearest" });
  }, [mode, landed]);

  const controls = useMemo<DndControls>(
    () => ({ press, register, release, toggle }),
    [press, register, release, toggle],
  );
  return { active, controls, drawn, grid, landed, placeholder };
}

interface GlideOptions {
  grid: RefObject<HTMLElement | null>;
  elements: RefObject<Map<string, HTMLElement>>;
  session: RefObject<Session | null>;
  drawn: ReadonlyMap<string, DndCell>;
  columns: number;
  paint: () => void;
}

/**
 * Moves items to their new cells from wherever they are on screen, so a change halfway through a glide
 * carries on from there.
 */
function useGlide({ grid, elements, session, drawn, columns, paint }: GlideOptions): void {
  const last = useRef({ columns, drawn });
  const glides = useRef(new Map<string, Animation>());

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { columns, drawn };
    const held = session.current;
    if (!grid.current || before.drawn === drawn) return;
    const metrics = measure(grid.current);
    const style = getComputedStyle(grid.current);
    const timing = {
      duration: milliseconds(style.getPropertyValue("--duration-overlay")),
      easing: style.getPropertyValue("--ease-out-quint").trim() || "ease-out",
    };
    // A new number of columns is a new page layout, not a move.
    const isStill = before.columns !== columns || timing.duration === 0;

    const starts: { id: string; element: HTMLElement; keyframe: Keyframe; box: Box }[] = [];
    for (const [id, element] of elements.current) {
      const cell = drawn.get(id);
      const was = before.drawn.get(id);
      if (!cell || !was) continue;
      if (held?.id === id && held.mode !== "keys") {
        glides.current.get(id)?.cancel();
        continue;
      }
      const isDrawnAway = element.style.translate !== "" || element.style.width !== "";
      if (!isDrawnAway && samePlace(cell, was)) continue;
      const from = boxOf(metrics, was);
      const to = boxOf(metrics, cell);
      const offset = shift(element);
      const isRunning = glides.current.get(id)?.playState === "running";
      if (isDrawnAway || isRunning) {
        from.width = pixels(getComputedStyle(element).width);
        from.height = pixels(getComputedStyle(element).height);
      }
      const x = (from.left - to.left) * metrics.sign + offset.x;
      const y = from.top - to.top + offset.y;
      const isResized =
        Math.abs(from.width - to.width) > 0.5 || Math.abs(from.height - to.height) > 0.5;
      const keyframe: Keyframe = { translate: `${x}px ${y}px` };
      if (isResized)
        Object.assign(keyframe, { height: `${from.height}px`, width: `${from.width}px` });
      // The item let go stays above the ones it lands between.
      if (isDrawnAway) keyframe.zIndex = "var(--layer-raised)";
      starts.push({ box: to, element, id, keyframe });
    }

    for (const { id, element, keyframe, box } of starts) {
      glides.current.get(id)?.cancel();
      element.style.translate = "";
      element.style.width = "";
      element.style.height = "";
      if (isStill) continue;
      const end: Keyframe = { ...keyframe, translate: "0px 0px" };
      if ("width" in keyframe)
        Object.assign(end, { height: `${box.height}px`, width: `${box.width}px` });
      glides.current.set(id, element.animate([keyframe, end], timing));
    }
    if (held && held.mode !== "keys") paint();
  }, [grid, elements, session, drawn, columns, paint]);
}

/**
 * The number of columns for the width an element has, from the widest entry that fits:
 * `useDndColumns(ref, { 0: 2, 640: 6 })` is 2 columns, then 6 from 640px.
 */
export function useDndColumns(
  ref: RefObject<HTMLElement | null>,
  widths: Readonly<Record<number, number>>,
): number {
  const entries = Object.entries(widths)
    .map(([width, count]) => [Number(width), wholeColumns(count)] as const)
    .sort((a, b) => a[0] - b[0]);
  const [width, setWidth] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  let columns = entries[0]?.[1] ?? 1;
  for (const [from, count] of entries) if (width >= from) columns = count;
  return columns;
}
