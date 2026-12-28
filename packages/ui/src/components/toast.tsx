"use client";

/* oxlint-disable react-doctor/only-export-components */

import { Toast, type ToastObject } from "@base-ui/react/toast";
import {
  CheckCircle2FilledIcon,
  CircleInfoFilledIcon,
  CircleXFilledIcon,
  ExclamationCircleFilledIcon,
  LoadingCircleFilledIcon,
} from "@compose/symbols";
import React, { useEffect, useState, type CSSProperties } from "react";
import { useReducedMotion } from "../lib/motion";
import { cn } from "../lib/utils";
import { TextMorph } from "./text-morph";
import { fade, numbers } from "torph";
import { words } from "torph/plugins/words";
import { useSquircle } from "../lib/squircle";

type AnchorRect = {
  bottom: number;
  height: number;
  left: number;
  right: number;
  top: number;
  width: number;
};

type AnchoredToastData = {
  anchorRect?: AnchorRect;
  groupKey?: string;
  tooltipStyle?: boolean;
};

function getAnchorRect(anchor: Element | null | undefined): AnchorRect | null {
  if (!anchor?.isConnected) {
    return null;
  }

  const rect = anchor.getBoundingClientRect();

  return {
    bottom: rect.bottom,
    height: rect.height,
    left: rect.left,
    right: rect.right,
    top: rect.top,
    width: rect.width,
  };
}

type BaseToastManager = ReturnType<typeof Toast.createToastManager>;
type BaseToastInput = Parameters<BaseToastManager["add"]>[0];
type ToastInput = BaseToastInput;
type ToastId = Parameters<BaseToastManager["update"]>[0];

/**
 * A toast is one line: a title, never a description. Base UI would accept a description, so the
 * managers are typed to refuse it and the renderers never draw one.
 */
export type ToastLine = Omit<BaseToastInput, "description" | "title"> & {
  description?: never;
  title: string;
};

type ToastPromiseLine = string | ToastLine;

type ToastPromiseOptions<Value> = {
  loading: ToastPromiseLine;
  success: ToastPromiseLine | ((result: Value) => ToastPromiseLine);
  error: ToastPromiseLine | ((error: unknown) => ToastPromiseLine);
};

/** Base UI's manager with its `add`, `update` and `promise` narrowed to one-line toasts. */
export type ToastManager = Omit<BaseToastManager, "add" | "update" | "promise"> & {
  add(options: ToastLine): string;
  update(id: string, options: Partial<Omit<ToastLine, "id">>): void;
  promise<Value>(promise: Promise<Value>, options: ToastPromiseOptions<Value>): Promise<Value>;
};

function snapshotAnchoredToastInput(toast: ToastInput): ToastInput {
  const anchorRect = getAnchorRect(toast.positionerProps?.anchor);
  if (!anchorRect) {
    return toast;
  }

  return {
    ...toast,
    data: {
      ...toast.data,
      anchorRect,
    },
  };
}

function getAnchoredToastGroupKey(toast: ToastInput): string | null {
  const groupKey = (toast.data as AnchoredToastData | undefined)?.groupKey;
  return typeof groupKey === "string" && groupKey.length > 0 ? groupKey : null;
}

function getAnchoredToastCleanupDelay(toast: ToastInput): number | null {
  return typeof toast.timeout === "number" && Number.isFinite(toast.timeout) && toast.timeout > 0
    ? toast.timeout
    : null;
}

function createAnchoredToastManager(): BaseToastManager {
  const manager = Toast.createToastManager();
  const add = manager.add.bind(manager);
  const update = manager.update.bind(manager);
  const groupedToastIds = new Map<string, ToastId>();
  const cleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function scheduleGroupCleanup(groupKey: string, toastId: ToastId, toast: ToastInput): void {
    const existingTimer = cleanupTimers.get(groupKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const delay = getAnchoredToastCleanupDelay(toast);
    if (delay === null) {
      cleanupTimers.delete(groupKey);
      return;
    }

    const timer = setTimeout(() => {
      if (groupedToastIds.get(groupKey) === toastId) {
        groupedToastIds.delete(groupKey);
      }
      cleanupTimers.delete(groupKey);
    }, delay);
    cleanupTimers.set(groupKey, timer);
  }

  manager.add = ((toast: ToastInput) => {
    const nextToast = snapshotAnchoredToastInput(toast);
    const groupKey = getAnchoredToastGroupKey(nextToast);
    if (!groupKey) {
      return add(nextToast);
    }

    const existingToastId = groupedToastIds.get(groupKey);
    if (existingToastId) {
      update(existingToastId, nextToast);
      scheduleGroupCleanup(groupKey, existingToastId, nextToast);
      return existingToastId as ReturnType<BaseToastManager["add"]>;
    }

    const toastId = add(nextToast) as ToastId;
    groupedToastIds.set(groupKey, toastId);
    scheduleGroupCleanup(groupKey, toastId, nextToast);
    return toastId as ReturnType<BaseToastManager["add"]>;
  }) as BaseToastManager["add"];
  return manager;
}

export const anchoredToastManager: ToastManager = createAnchoredToastManager();

type ToastProgressData = {
  progress?: {
    value: number;
    max: number;
    label?: string;
    showCount?: boolean;
  };
};

function getToastProgress(
  toast: ToastObject<Record<string, unknown>>,
): ToastProgressData["progress"] | null {
  const progress = (toast.data as ToastProgressData | undefined)?.progress;
  if (!progress || !Number.isFinite(progress.value) || !Number.isFinite(progress.max)) {
    return null;
  }
  if (progress.max <= 0) {
    return null;
  }
  return progress;
}

/** The count shown at a toast's end, e.g. `4/10`; finished work never reads past its total. */
function formatToastProgress(progress: NonNullable<ToastProgressData["progress"]>): string {
  const value = Math.min(Math.max(Math.round(progress.value), 0), Math.ceil(progress.max));
  return `${value}/${Math.ceil(progress.max)}`;
}

const TOAST_ICONS = {
  error: CircleXFilledIcon,
  info: CircleInfoFilledIcon,
  loading: LoadingCircleFilledIcon,
  success: CheckCircle2FilledIcon,
  warning: ExclamationCircleFilledIcon,
} as const;

function ToastProgressIcon({
  progress,
}: {
  progress: NonNullable<ToastProgressData["progress"]>;
}): React.ReactElement {
  const max = Math.max(1, progress.max);
  const value = Math.min(Math.max(progress.value, 0), max);
  // Outer diameter 15 of the 18px box, the drawn size of the other status icons, so the ring starts
  // as far from the toast's edge as they do.
  const radius = 6.5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / max) * circumference;

  return (
    <div className="grid size-4.5 shrink-0 place-items-center text-muted-foreground">
      <progress
        aria-label={progress.label ?? "Import progress"}
        className="sr-only"
        max={max}
        value={value}
      />
      <svg aria-hidden="true" className="size-4.5 -rotate-90" viewBox="0 0 18 18">
        <circle
          className="opacity-20"
          cx="9"
          cy="9"
          fill="none"
          r={radius}
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          className="transition-[stroke-dashoffset] duration-(--duration-overlay) ease-out-quint motion-reduce:transition-none"
          cx="9"
          cy="9"
          fill="none"
          r={radius}
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

/**
 * The status icon. A new state pops its glyph in (from 0.8, with a slight overshoot) in place of the
 * old one. The slot is always there and closes to nothing for a plain toast, on the title morph's own
 * duration and curve, so the text and the space beside it move together when a state comes or goes.
 */
function ToastStatusIcon({
  toast,
}: {
  toast: ToastObject<Record<string, unknown>>;
}): React.ReactElement {
  const progress = getToastProgress(toast);
  const Icon = toast.type ? TOAST_ICONS[toast.type as keyof typeof TOAST_ICONS] : undefined;
  // The ring and each type are separate states; the ring keeps its key while the count moves, so
  // its stroke still eases between steps instead of remounting.
  const state = progress ? "progress" : Icon ? toast.type : undefined;

  return (
    <div
      className={cn(
        "grid h-lh shrink-0 place-items-center transition-[width,margin] duration-(--toast-morph-duration) ease-(--toast-morph-ease) motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
        // A closed slot also takes back the row's gap.
        state ? "w-4.5" : "-me-2 w-0",
      )}
      data-slot="toast-icon"
      style={TITLE_MORPH_STYLE}
    >
      {state ? (
        <div
          className="grid place-items-center transition-[scale,opacity] duration-180 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] motion-reduce:transition-none starting:scale-80 starting:opacity-0"
          key={state}
        >
          {progress ? (
            <ToastProgressIcon progress={progress} />
          ) : Icon ? (
            <Icon className={cn("size-4.5 shrink-0", toastIconClassName(toast.type))} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const TOAST_ICON_CLASS_NAMES = {
  error: "text-destructive dark:text-destructive-foreground",
  info: "text-info",
  loading: "motion-safe:animate-spin text-muted-foreground opacity-90",
  success: "text-success",
  warning: "text-warning",
} as const;

function toastIconClassName(type: string | undefined): string {
  return (
    TOAST_ICON_CLASS_NAMES[type as keyof typeof TOAST_ICON_CLASS_NAMES] ?? "text-muted-foreground"
  );
}

type ToastData = ToastObject<Record<string, unknown>>;

// A changed word swaps whole and fades, so the letters inside a word keep their shaping. One stable
// array keeps torph on the same plugin set.
const TITLE_PLUGINS = [words(), fade()];
const TITLE_MORPH_DURATION_MS = 240;
const TITLE_MORPH_EASE = "cubic-bezier(0.25, 0.8, 0.25, 1)";
const TITLE_MORPH_STYLE = {
  "--toast-morph-duration": `${TITLE_MORPH_DURATION_MS}ms`,
  "--toast-morph-ease": TITLE_MORPH_EASE,
} as CSSProperties;

/** The toast's title, morphing in place when the toast changes to another message. */
function ToastTitle({
  toast,
  ...props
}: Omit<Toast.Title.Props, "children"> & { toast: ToastData }): React.ReactElement | null {
  return toast.title ? (
    <Toast.Title {...props}>
      <TextMorph duration={TITLE_MORPH_DURATION_MS} ease={TITLE_MORPH_EASE} plugins={TITLE_PLUGINS}>
        {toast.title}
      </TextMorph>
    </Toast.Title>
  ) : null;
}

// Progress counts only roll by place value; one stable array keeps torph on the same plugin set.
const COUNT_PLUGINS = [numbers()];

/**
 * Padding at a toast's start and end, from the icon's edge and the end slot's edge. The icon's
 * glyph is drawn 1.5px inside its 18px box, so the start reads 13.5px from the edge; a count at
 * the end takes the same 13.5px so both ends of the line sit equally far in. An action button
 * instead sits `--toast-inset` from the end (see `ToastContent`), concentric with the toast's
 * corner, and its own padding brings its label to the same optical inset.
 */
const TOAST_CONTENT_CLASS_NAME =
  "pointer-events-auto flex min-h-10 items-center gap-2 overflow-hidden ps-3 pe-[13.5px] text-sm leading-5 transition-opacity duration-(--duration-control) has-data-[slot=toast-action]:pe-(--toast-inset) data-behind:not-data-expanded:pointer-events-none data-behind:opacity-0 data-expanded:opacity-100";

/**
 * One line: status icon, title, then an end slot for a count (`4/10`) or the toast's action
 * (undo, retry). Both are pushed to the end edge. Callers provide short titles. The count
 * is tabular and morphs by place value on the ring's own duration and curve, so a step up or down
 * moves the digits and the ring together and the line never shifts under it.
 */
function ToastRow({ toast }: { toast: ToastObject<Record<string, unknown>> }): React.ReactElement {
  const progress = getToastProgress(toast);

  return (
    <>
      <ToastStatusIcon toast={toast} />
      <ToastTitle
        className="min-w-0 flex-1 py-2.5 font-medium"
        data-slot="toast-title"
        toast={toast}
      />
      {progress && progress.showCount !== false ? (
        <span
          className="inline-flex shrink-0 text-muted-foreground tabular-nums"
          data-slot="toast-count"
        >
          <TextMorph plugins={COUNT_PLUGINS}>{formatToastProgress(progress)}</TextMorph>
        </span>
      ) : null}
      {toast.actionProps ? (
        <Toast.Action
          className="relative h-7 shrink-0 cursor-pointer rounded-[calc(var(--toast-radius)-var(--toast-inset))] bg-foreground/8 px-2 font-medium text-foreground outline-none transition-colors duration-(--duration-control) ease-out-quint after:absolute after:-inset-(--toast-inset) hover:bg-foreground/12 focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring active:bg-foreground/16"
          data-slot="toast-action"
        >
          {toast.actionProps.children}
        </Toast.Action>
      ) : null}
    </>
  );
}

interface ToastSurfaceProps extends React.ComponentProps<"div"> {
  /** Repeat count of a duplicate toast; each increase plays one bounce. */
  bounce?: number;
}

const BOUNCE_KEYFRAMES = [
  { scale: 1 },
  { scale: 1.055, offset: 0.35 },
  { scale: 0.985, offset: 0.7 },
  { scale: 1 },
];

/** Plays one short scale bounce on `element` whenever `count` rises; never on mount. */
function useBounce(element: React.RefObject<HTMLElement | null>, count: number): void {
  const previous = React.useRef(count);
  const running = React.useRef<Animation | undefined>(undefined);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (count > previous.current && !reduced) {
      running.current?.cancel();
      running.current = element.current?.animate(BOUNCE_KEYFRAMES, {
        duration: 310,
        easing: "ease-out",
      });
    }
    previous.current = count;
  }, [count, element, reduced]);
}

/**
 * The body of a toast: the popover colour, solid and with no edge, clipped to a squircle. The clip would
 * cut a shadow, so the shadow sits on the toast root. A stacked toast sets `--toast-shade` to darken
 * itself a little for each toast in front of it.
 */
function ToastSurface({
  bounce = 0,
  className,
  children,
  style,
  ...props
}: ToastSurfaceProps): React.ReactElement {
  const squircle = useSquircle<HTMLDivElement>();
  useBounce(squircle.ref, bounce);

  return (
    <div
      {...props}
      className={cn(
        "relative rounded-(--toast-radius) bg-[color-mix(in_srgb,var(--popover),var(--color-black)_var(--toast-shade,0%))]",
        className,
      )}
      data-slot="toast-surface"
      ref={squircle.ref}
      style={{ ...style, ...squircle.style }}
    >
      {children}
    </div>
  );
}

const ANCHORED_TOAST_VIEWPORT_STYLE = {
  pointerEvents: "none",
  zIndex: 60,
} satisfies CSSProperties;

function useAnchorRect(anchor: Element | null | undefined): AnchorRect | null {
  const [rect, setRect] = useState<AnchorRect | null>(() => getAnchorRect(anchor));

  useEffect(() => {
    const update = () => setRect(getAnchorRect(anchor));

    update();

    if (!anchor?.isConnected) {
      return undefined;
    }

    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    resizeObserver?.observe(anchor);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [anchor]);

  return rect;
}

function getToastAnchorStyle(
  rect: AnchorRect,
  positionerProps: ToastObject<Record<string, unknown>>["positionerProps"] | undefined,
): CSSProperties {
  const side = positionerProps?.side ?? "top";
  const sideOffset =
    typeof positionerProps?.sideOffset === "number" ? positionerProps.sideOffset : 4;
  const position = positionerProps?.positionMethod ?? "fixed";
  const scrollLeft = position === "absolute" ? window.scrollX : 0;
  const scrollTop = position === "absolute" ? window.scrollY : 0;

  return {
    left: rect.left + rect.width / 2 + scrollLeft,
    pointerEvents: "none",
    position,
    top: (side === "bottom" ? rect.bottom + sideOffset : rect.top - sideOffset) + scrollTop,
    transform: side === "bottom" ? "translateX(-50%)" : "translate(-50%, -100%)",
    zIndex: 60,
  };
}

function AnchoredToastItem({
  toast,
}: {
  toast: ToastObject<Record<string, unknown>>;
}): React.ReactElement | null {
  const toastData = toast.data as AnchoredToastData | undefined;
  const tooltipStyle = toastData?.tooltipStyle ?? false;
  const positionerProps = toast.positionerProps;
  const liveAnchorRect = useAnchorRect(positionerProps?.anchor);
  const anchorRect = liveAnchorRect ?? toastData?.anchorRect ?? null;

  if (!anchorRect) {
    return null;
  }

  const { className, sideOffset, style, ...basePositionerProps } = positionerProps ?? {};
  const positionerClassName = typeof className === "string" ? className : undefined;
  const positionerStyle = {
    ...(style as CSSProperties | undefined),
    ...getToastAnchorStyle(anchorRect, positionerProps),
  } satisfies CSSProperties;

  return (
    <Toast.Positioner
      {...basePositionerProps}
      className={cn(
        "z-[60] max-w-[min(--spacing(64),var(--available-width))]",
        positionerClassName,
      )}
      data-slot="toast-positioner"
      sideOffset={sideOffset ?? 4}
      style={positionerStyle}
      toast={toast}
    >
      <Toast.Root
        className={cn(
          "group/toast pointer-events-auto relative text-popover-foreground text-xs shadow-(--elevation-toast) transition-[scale,box-shadow] data-ending-style:scale-98 data-ending-style:shadow-none data-starting-style:scale-98 data-starting-style:shadow-none",
          tooltipStyle
            ? "rounded-(--toast-radius) [--toast-radius:var(--radius-xl)]"
            : "rounded-(--toast-radius) [--toast-inset:6px] [--toast-radius:var(--radius-2xl)]",
        )}
        data-slot="toast-popup"
        toast={toast}
      >
        <ToastSurface className="transition-opacity duration-(--duration-control) group-data-ending-style/toast:opacity-0 group-data-starting-style/toast:opacity-0">
          {tooltipStyle ? (
            <Toast.Content className="pointer-events-auto px-2 py-1">
              <ToastTitle className="font-medium" data-slot="toast-title" toast={toast} />
            </Toast.Content>
          ) : (
            <Toast.Content className={TOAST_CONTENT_CLASS_NAME}>
              <ToastRow toast={toast} />
            </Toast.Content>
          )}
        </ToastSurface>
      </Toast.Root>
    </Toast.Positioner>
  );
}

function AnchoredToasts(): React.ReactElement {
  const { toasts } = Toast.useToastManager();

  return (
    <Toast.Portal data-slot="toast-portal-anchored">
      <Toast.Viewport
        className="fixed inset-0 outline-none"
        data-slot="toast-viewport-anchored"
        style={ANCHORED_TOAST_VIEWPORT_STYLE}
      >
        {toasts.map((toast) => (
          <AnchoredToastItem key={toast.id} toast={toast} />
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

const TOAST_LAYER_Z_INDEX = 60;
const TOAST_VIEWPORT_STYLE = {
  zIndex: TOAST_LAYER_Z_INDEX,
} satisfies CSSProperties;

type SwipeDirection = "up" | "down" | "left" | "right";

function getSwipeDirection(position: ToastPosition): SwipeDirection[] {
  const verticalDirection: SwipeDirection = position.startsWith("top") ? "up" : "down";

  if (position.includes("center")) {
    return [verticalDirection];
  }

  if (position.includes("left")) {
    return ["left", verticalDirection];
  }

  return ["right", verticalDirection];
}

function Toasts({ position }: { position: ToastPosition }): React.ReactElement {
  const { toasts } = Toast.useToastManager();
  const swipeDirection = getSwipeDirection(position);

  return (
    <Toast.Portal data-slot="toast-portal">
      <Toast.Viewport
        className={cn(
          "fixed mx-auto flex w-[calc(100%-var(--toast-inset)*2)] max-w-70 [--toast-inset:--spacing(4)] sm:[--toast-inset:--spacing(8)]",
          // Vertical positioning
          "data-[position*=top]:top-(--toast-inset)",
          "data-[position*=bottom]:bottom-[max(var(--toast-inset),env(safe-area-inset-bottom,0px))]",
          // Horizontal positioning
          "data-[position*=left]:left-(--toast-inset)",
          "data-[position*=right]:right-(--toast-inset)",
          "data-[position*=center]:left-1/2 data-[position*=center]:-translate-x-1/2",
        )}
        data-position={position}
        data-slot="toast-viewport"
        style={TOAST_VIEWPORT_STYLE}
      >
        {toasts.map((toast) => {
          return (
            <Toast.Root
              className={cn(
                "group/toast absolute z-[calc(9999-var(--toast-index))] h-(--toast-calc-height) w-full select-none rounded-(--toast-radius) text-popover-foreground shadow-(--elevation-toast) [--toast-inset:6px] [--toast-radius:var(--radius-2xl)] [--toast-shade:calc(1%*max(0,var(--toast-index,0)))] [transition:transform_var(--duration-overlay)_var(--ease-out-quint),box-shadow_var(--duration-overlay),height_var(--duration-control)] data-expanded:[--toast-shade:0%] dark:[--toast-shade:calc(6%*max(0,var(--toast-index,0)))] dark:data-expanded:[--toast-shade:0%]",
                // Base positioning using data-position
                "data-[position*=right]:right-0 data-[position*=right]:left-auto",
                "data-[position*=left]:right-auto data-[position*=left]:left-0",
                "data-[position*=center]:right-0 data-[position*=center]:left-0",
                "data-[position*=top]:top-0 data-[position*=top]:bottom-auto data-[position*=top]:origin-top",
                "data-[position*=bottom]:top-auto data-[position*=bottom]:bottom-0 data-[position*=bottom]:origin-bottom",
                // Gap fill for hover
                "after:absolute after:left-0 after:h-[calc(var(--toast-gap)+1px)] after:w-full",
                "data-[position*=top]:after:top-full",
                "data-[position*=bottom]:after:bottom-full",
                // Define some variables
                "[--toast-calc-height:var(--toast-frontmost-height,var(--toast-height))] [--toast-gap:--spacing(3)] [--toast-peek:--spacing(3)] [--toast-scale:calc(max(0,1-(var(--toast-index)*.1)))] [--toast-shrink:calc(1-var(--toast-scale))]",
                // Define offset-y variable
                "data-[position*=top]:[--toast-calc-offset-y:calc(var(--toast-offset-y)+var(--toast-index)*var(--toast-gap)+var(--toast-swipe-movement-y))]",
                "data-[position*=bottom]:[--toast-calc-offset-y:calc(var(--toast-offset-y)*-1+var(--toast-index)*var(--toast-gap)*-1+var(--toast-swipe-movement-y))]",
                // Default state transform
                "data-[position*=top]:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+(var(--toast-index)*var(--toast-peek))+(var(--toast-shrink)*var(--toast-calc-height))))_scale(var(--toast-scale))]",
                "data-[position*=bottom]:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--toast-peek))-(var(--toast-shrink)*var(--toast-calc-height))))_scale(var(--toast-scale))]",
                // Limited state: the surface fades, so the shadow goes with it
                "data-limited:shadow-none",
                // Expanded state
                "data-expanded:h-(--toast-height)",
                "data-position:data-expanded:transform-[translateX(var(--toast-swipe-movement-x))_translateY(var(--toast-calc-offset-y))]",
                // Starting and ending animations
                "data-[position*=top]:data-starting-style:transform-[translateY(calc(-100%-var(--toast-inset)))]",
                "data-[position*=bottom]:data-starting-style:transform-[translateY(calc(100%+var(--toast-inset)))]",
                "data-ending-style:shadow-none",
                // Reduced motion: no slide in; the surface fades instead (see ToastSurface)
                "motion-reduce:data-starting-style:transform-none!",
                // ...and no slide or stack travel out: leaving keeps the resting (or swiped) transform
                // while the surface fades, and stack changes snap instead of gliding.
                "motion-reduce:[transition:box-shadow_var(--duration-overlay),height_var(--duration-control)]",
                "motion-reduce:data-ending-style:data-[position*=top]:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+(var(--toast-index)*var(--toast-peek))+(var(--toast-shrink)*var(--toast-calc-height))))_scale(var(--toast-scale))]!",
                "motion-reduce:data-ending-style:data-[position*=bottom]:transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--toast-peek))-(var(--toast-shrink)*var(--toast-calc-height))))_scale(var(--toast-scale))]!",
                "motion-reduce:data-expanded:data-ending-style:data-position:transform-[translateX(var(--toast-swipe-movement-x))_translateY(var(--toast-calc-offset-y))]!",
                // Ending animations (direction-aware)
                "data-ending-style:not-data-limited:not-data-swipe-direction:transform-[translateY(calc(100%+var(--toast-inset)))]",
                "data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-100%-var(--toast-inset)))_translateY(var(--toast-calc-offset-y))]",
                "data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+100%+var(--toast-inset)))_translateY(var(--toast-calc-offset-y))]",
                "data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-100%-var(--toast-inset)))]",
                "data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+100%+var(--toast-inset)))]",
                // Ending animations (expanded)
                "data-expanded:data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-100%-var(--toast-inset)))_translateY(var(--toast-calc-offset-y))]",
                "data-expanded:data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+100%+var(--toast-inset)))_translateY(var(--toast-calc-offset-y))]",
                "data-expanded:data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-100%-var(--toast-inset)))]",
                "data-expanded:data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+100%+var(--toast-inset)))]",
              )}
              data-position={position}
              key={toast.id}
              swipeDirection={swipeDirection}
              toast={toast}
            >
              <ToastSurface
                className="size-full transition-opacity duration-(--duration-overlay) motion-reduce:group-data-starting-style/toast:opacity-0 group-data-ending-style/toast:opacity-0 group-data-limited/toast:opacity-0"
                bounce={(toast.data as { bounce?: number } | undefined)?.bounce}
              >
                <Toast.Content className={TOAST_CONTENT_CLASS_NAME}>
                  <ToastRow toast={toast} />
                </Toast.Content>
              </ToastSurface>
            </Toast.Root>
          );
        })}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

/** The surface shared by every toast added without an id. */
const STATUS_TOAST_ID = "compose-status";

/**
 * Toasts without an `id` share one surface, the live status of what the user is doing: a new message
 * takes over the one on screen, morphing its icon and title. Give work that runs on its own an `id`,
 * and it stacks as a toast of its own.
 *
 * Repeating the message on a surface restarts its timer and bounces it (`data.bounce` counts the
 * repeats). A promise that settles after its surface moved on, or was dismissed, says nothing.
 */
function createStatusToastManager(): ToastManager {
  const manager = Toast.createToastManager();
  const baseAdd = manager.add.bind(manager);
  const baseUpdate = manager.update.bind(manager);
  const open = new Map<string, { type?: string; title?: React.ReactNode; bounce: number }>();
  /** The promise each surface is waiting on. */
  const tasks = new Map<string, symbol>();

  const add = (toast: ToastInput): string => {
    const id = toast.id ?? STATUS_TOAST_ID;
    const last = open.get(id);
    const repeated = last !== undefined && last.type === toast.type && last.title === toast.title;
    const bounce = (last?.bounce ?? 0) + (repeated ? 1 : 0);
    open.set(id, { type: toast.type, title: toast.title, bounce });
    tasks.delete(id);
    // Base UI merges into an open toast, so what the last message set is cleared by name.
    return baseAdd({
      actionProps: undefined,
      onRemove: undefined,
      priority: undefined,
      timeout: undefined,
      type: undefined,
      ...toast,
      data: { ...toast.data, bounce },
      id,
      onClose: () => {
        open.delete(id);
        tasks.delete(id);
        toast.onClose?.();
      },
    });
  };

  const line = (options: ToastPromiseLine): ToastLine =>
    typeof options === "string" ? { title: options } : options;

  return {
    ...manager,
    add,
    update(id, updates) {
      const last = open.get(id);
      if (last) {
        open.set(id, {
          type: updates.type ?? last.type,
          title: updates.title ?? last.title,
          bounce: last.bounce,
        });
        if (updates.data) {
          baseUpdate(id, { ...updates, data: { ...updates.data, bounce: last.bounce } });
          return;
        }
      }
      baseUpdate(id, updates);
    },
    promise(promise, options) {
      const id = add({ ...line(options.loading), type: "loading" });
      const task = Symbol(id);
      tasks.set(id, task);
      const settle = (type: "success" | "error", options: () => ToastPromiseLine) => {
        if (tasks.get(id) === task) {
          add({ ...line(options()), id, type });
        }
      };
      return promise.then(
        (result) => {
          const { success } = options;
          settle("success", () => (typeof success === "function" ? success(result) : success));
          return result;
        },
        (reason: unknown) => {
          const { error } = options;
          settle("error", () => (typeof error === "function" ? error(reason) : error));
          throw reason;
        },
      );
    },
  };
}

export const toastManager: ToastManager = createStatusToastManager();
export type ToastPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

// The managers are Base UI's own, typed to refuse a description; the provider takes the wider type.
type ProviderManager = Toast.Provider.Props["toastManager"];

export interface ToastProviderProps extends Toast.Provider.Props {
  position?: ToastPosition;
}

export function ToastProvider({
  children,
  position = "bottom-right",
  ...props
}: ToastProviderProps): React.ReactElement {
  return (
    <Toast.Provider toastManager={toastManager as ProviderManager} {...props}>
      {children}
      <Toasts position={position} />
    </Toast.Provider>
  );
}

export function AnchoredToastProvider({
  children,
  ...props
}: Toast.Provider.Props): React.ReactElement {
  return (
    <Toast.Provider toastManager={anchoredToastManager as ProviderManager} {...props}>
      {children}
      <AnchoredToasts />
    </Toast.Provider>
  );
}

export { Toast as ToastPrimitive };
