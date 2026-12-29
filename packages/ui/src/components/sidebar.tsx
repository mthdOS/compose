"use client";

/* oxlint-disable react-doctor/only-export-components, max-lines */

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { createContext, use, type ReactNode } from "react";
import { useMediaQuery } from "../hooks/use-media";
import { cn } from "../lib/utils";
import { EASE_OUT_QUINT } from "../lib/motion";
import { AnimatePresence, LazyMotion, domMax, m, useReducedMotion } from "motion/react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { createPortal } from "react-dom";
import { SidebarLeftHiddenIcon, SidebarLeftIcon } from "@compose/symbols/unicode";
import { Button } from "./button";
import { Drawer, DrawerDescription, DrawerHeader, DrawerPopup, DrawerTitle } from "./drawer";
import { Input } from "./input";
import { Popover, PopoverPopup } from "./popover";
import { Separator } from "./separator";
import { Skeleton } from "./skeleton";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

/** The fill of the two looks that have one. */
const filled =
  "hover:bg-sidebar-accent active:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-popup-open:hover:bg-sidebar-accent";

/** Forced colors drops fills and shadows, so there an outline marks the current item. */
const forcedOutline =
  "forced-colors:data-[active=true]:outline-2 forced-colors:data-[active=true]:-outline-offset-2 forced-colors:data-[active=true]:outline-[Highlight] forced-colors:data-within:outline-2 forced-colors:data-within:-outline-offset-2 forced-colors:data-within:outline-[Highlight]";

/**
 * Centers a tile, such as a logo or an avatar, on the icons of the other rows, whether the sidebar is open or closed to
 * icons. The names after a 20px or 24px tile also line up with the others. A 32px one needs more room.
 */
const tileInIconColumn =
  "[&>[class*='size-5']:not(:last-child)]:-mx-0.5 [&>[class*='size-6']:not(:last-child)]:-mx-1 [&>[class*='size-8']:not(:last-child)]:-ms-2";

const sidebarMenuButtonVariants = cva(
  // Only the sides clip, so the line beside the current item can slide past the top and bottom.
  `${tileInIconColumn} peer/menu-button relative flex w-full cursor-pointer items-center gap-2 overflow-x-clip rounded-lg px-2 text-start text-sm text-sidebar-foreground outline-hidden ring-sidebar-ring transition-[width,background-color,color,opacity,transform] in-data-restored:transition-[background-color,color,opacity,transform] duration-(--duration-control) ease-out-quint motion-reduce:transition-none hover:text-sidebar-accent-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-inset active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-(--opacity-disabled) group-has-[>[data-sidebar=menu-action]]/menu-item:pe-8 group-has-[>[data-sidebar=menu-badge]]/menu-item:pe-12 group-has-[>[data-sidebar=menu-badge]~[data-sidebar=menu-action],>[data-sidebar=menu-action]~[data-sidebar=menu-badge]]/menu-item:pe-20 aria-disabled:pointer-events-none aria-disabled:opacity-(--opacity-disabled) data-[active=true]:text-sidebar-accent-foreground data-popup-open:text-sidebar-accent-foreground data-within:text-sidebar-accent-foreground group-data-[collapsible=icon]:w-8! group-data-[collapsible=icon]:whitespace-nowrap group-data-[reader-focus-sidebar=true]/sidebar-wrapper:gap-2.25 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5 [&>span:last-child]:truncate in-data-mobile:[&>span:last-child]:whitespace-normal pointer-coarse:[&>span:last-child]:whitespace-normal group-data-[collapsible=icon]:[&>span:last-child]:whitespace-nowrap! [&>svg:not([class*='size-'])]:size-4 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[&>svg:not([class*='size-'])]:size-4.5 [&>svg]:shrink-0`,
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default:
          "min-h-(--row) py-[calc((var(--row)-1lh)/2)] [--row:var(--control-xs)] in-data-mobile:[--row:--spacing(11)] pointer-coarse:[--row:--spacing(11)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[--row:--spacing(10)] in-data-mobile:text-ui group-data-[collapsible=icon]:pe-2! group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6",
        lg: "min-h-12 py-1 in-data-mobile:text-ui group-data-[reader-focus-sidebar=true]/sidebar-wrapper:min-h-13 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6 group-data-[collapsible=icon]:pe-0!",
        md: "min-h-(--row) py-[calc((var(--row)-1lh)/2)] [--row:var(--control-md)] in-data-mobile:[--row:--spacing(11)] pointer-coarse:[--row:--spacing(11)] in-data-mobile:text-ui group-data-[collapsible=icon]:pe-2! group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[--row:--spacing(11)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6",
        sm: "min-h-(--row) py-[calc((var(--row)-1lh)/2)] [--row:var(--control-2xs)] in-data-mobile:[--row:--spacing(11)] pointer-coarse:[--row:--spacing(11)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[--row:--spacing(7.5)] text-xs group-data-[collapsible=icon]:pe-2! in-data-mobile:text-sm group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-sm group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-5",
      },
      variant: {
        default: "",
        filled: `${forcedOutline} hover:bg-sidebar-accent active:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-popup-open:bg-sidebar-accent data-within:bg-sidebar-accent`,
        outline: `${filled} bg-background shadow-[0_0_0_1px_var(--sidebar-border)] hover:shadow-[0_0_0_1px_var(--sidebar-accent)]`,
        raised: `${forcedOutline} hover:bg-sidebar-accent active:bg-sidebar-accent data-popup-open:bg-sidebar-accent data-[active=true]:bg-popover data-[active=true]:shadow-[0_0_0_1px_var(--sidebar-border),var(--elevation-raised)] data-within:bg-popover data-within:shadow-[0_0_0_1px_var(--sidebar-border),var(--elevation-raised)]`,
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/90 hover:text-secondary-foreground active:bg-secondary/80 data-[active=true]:bg-secondary data-[active=true]:font-medium data-[active=true]:text-secondary-foreground data-popup-open:hover:bg-secondary/90 data-popup-open:hover:text-secondary-foreground",
      },
    },
  },
);

/** Puts a badge or action level with the first line of its row, whatever the row's height. */
const centeredInRow =
  "top-[calc(var(--row)/2)] -translate-y-1/2 [--row:var(--control-xs)] in-data-mobile:[--row:--spacing(11)] pointer-coarse:[--row:--spacing(11)] not-in-data-mobile:not-pointer-coarse:peer-data-[size=sm]/menu-button:[--row:var(--control-2xs)] not-in-data-mobile:not-pointer-coarse:peer-data-[size=md]/menu-button:[--row:var(--control-md)] peer-data-[size=lg]/menu-button:[--row:--spacing(12)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[--row:--spacing(10)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:peer-data-[size=sm]/menu-button:[--row:--spacing(7.5)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:peer-data-[size=md]/menu-button:[--row:--spacing(11)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:peer-data-[size=lg]/menu-button:[--row:--spacing(13)]";

/** Whether this is a strip of icons: a sidebar closed with `collapsible="icon"`, or a `SidebarStrip`. */
const StripContext = createContext(false);

/** What an item in the strip shares with its sub-items, which open beside it. */
interface ItemContextProps {
  /** Where the sub-items go while they are open beside the strip. */
  container: HTMLElement | null;
  isOpen: boolean;
  hasSub: boolean;
  hasCurrent: boolean;
  setHasSub: (hasSub: boolean) => void;
  setHasCurrent: (hasCurrent: boolean) => void;
}

const ItemContext = createContext<ItemContextProps | null>(null);
const NestedContext = createContext(false);

/** Shows a name in a tooltip when there is no room for it: in the strip, or when an ellipsis cuts it off. */
function NameTooltip({
  children,
  isDisabled,
  tooltip,
}: {
  children: React.ReactElement;
  isDisabled?: boolean;
  tooltip?: string | React.ComponentProps<typeof TooltipPopup>;
}) {
  const isStrip = use(StripContext);
  const [name, setName] = React.useState("");
  const popup = typeof tooltip === "string" ? { children: tooltip } : tooltip;

  return (
    <Tooltip
      disabled={isDisabled}
      onOpenChange={(isOpen, details) => {
        if (!isOpen) return;
        const cut = [...(details.trigger?.children ?? [])].find(
          (part) => part.matches("span") && part.scrollWidth > part.clientWidth,
        );
        if (isStrip ? !popup : !cut) details.cancel();
        else setName(cut?.textContent ?? "");
      }}
    >
      <TooltipTrigger render={children as React.ReactElement<Record<string, unknown>>} />
      <TooltipPopup align="center" side="right" {...(isStrip ? popup : { children: name })} />
    </Tooltip>
  );
}

/** Where the line beside the current item last was on screen, for the length of one render. */
const TrailContext = createContext<{ top?: number }>({});

/**
 * The line beside the current item. When another item becomes current, its line starts where the last one was, even
 * halfway through a slide, and the list scrolls to keep the item in view.
 */
function SidebarMarker(): React.ReactElement {
  const ref = React.useRef<HTMLSpanElement>(null);
  const trail = use(TrailContext);

  React.useLayoutEffect(() => {
    const line = ref.current;
    // In the strip a sub-item is hidden, and its parent has the line.
    if (!line || line.getClientRects().length === 0) return;
    const list = line.closest<HTMLElement>("[data-sidebar=content]");
    const from = trail.top;
    if (list && list.clientHeight > 0) {
      const box = list.getBoundingClientRect();
      const { bottom, top } = line.getBoundingClientRect();
      // The list only: scrollIntoView would move the page too.
      if (top < box.top || bottom > box.bottom) list.scrollTop += top - box.top - box.height / 2;
      if (from !== undefined) {
        // An item scrolled out of the list sends the line in from the nearest edge.
        const start = Math.min(Math.max(from, box.top - 16), box.bottom);
        line.style.transition = "none";
        line.style.translate = `0 ${start - line.getBoundingClientRect().top}px`;
        // Reading the position makes the browser take it as the start of the slide.
        line.getBoundingClientRect();
        line.style.transition = "";
        line.style.translate = "0 0";
      }
    }
    return () => {
      trail.top = line.getBoundingClientRect().top;
      // The next item's line reads this in the same render. After that it would be out of date.
      queueMicrotask(() => {
        trail.top = undefined;
      });
    };
  }, [trail]);

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-1.5 start-0 w-0.5 bg-sidebar-accent-foreground transition-[translate] duration-(--duration-overlay) ease-standard forced-colors:bg-[Highlight]"
      data-slot="sidebar-marker"
      ref={ref}
    />
  );
}

const SidebarReaderFocusContext = createContext(false);

export function SidebarReaderFocusProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: boolean;
}) {
  return (
    <SidebarReaderFocusContext.Provider value={value}>
      {children}
    </SidebarReaderFocusContext.Provider>
  );
}

export function useSidebarReaderFocus() {
  return use(SidebarReaderFocusContext);
}

const SIDEBAR_COOKIE_NAME: string = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE: number = 60 * 60 * 24 * 7;
const SIDEBAR_KEYBOARD_SHORTCUT: string = "b";

/** Where typing happens, and ⌘B means bold. */
function isEditing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches("input, textarea, select"))
  );
}

function readSidebarOpenCookie(): boolean | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }

  const entry = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`));

  if (!entry) {
    return undefined;
  }

  return entry.slice(`${SIDEBAR_COOKIE_NAME}=`.length) === "true";
}

const noopSubscribe = () => () => {};

/** Reads the cookie once per provider, so a second sidebar that saves its own state doesn't move this one. */
function savedOpenReader(): () => boolean | undefined {
  let saved: { open: boolean | undefined } | undefined;
  return () => (saved ??= { open: readSidebarOpenCookie() }).open;
}

export type SidebarContextProps = {
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
};

export const SidebarContext: React.Context<SidebarContextProps | null> =
  React.createContext<SidebarContextProps | null>(null);

/** Whether the page read right to left when the drawer last opened. */
const MirroredContext = createContext(false);

export function useSidebar(): SidebarContextProps {
  const context = use(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }

  return context;
}

const triggersIn = (wrapper: Element) => [
  ...wrapper.querySelectorAll<HTMLElement>("[data-sidebar=trigger]"),
];

const isShown = (element: Element) =>
  element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";

const centerOf = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

/**
 * Carries the trigger from where it was to where it is once the sidebar has opened or closed. That can be another
 * button, or one inside a part that clips, so a copy of it travels and the buttons hide their icon until it lands.
 * Returns a function that must run before the sidebar changes.
 */
function useTriggerGlide(
  wrapper: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  isMobile: boolean,
) {
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const flight = React.useRef<{ copy: HTMLElement; land: () => void } | null>(null);

  React.useLayoutEffect(() => () => flight.current?.land(), []);

  React.useLayoutEffect(() => {
    const from = start.current;
    start.current = null;
    const root = wrapper.current;
    const gap = root?.querySelector("[data-slot=sidebar-gap]");
    if (!from || !root || !gap || isMobile) return;
    flight.current?.land();
    const { transitionDuration, transitionTimingFunction } = getComputedStyle(gap);
    const duration = Number.parseFloat(transitionDuration) * 1000;
    if (!duration) return;

    // Everything is still where it was. Skip the transitions to their end for a moment, to see where it will be.
    const triggers = triggersIn(root);
    const before = new Map(triggers.map((trigger) => [trigger, centerOf(trigger)]));
    const moves = root
      .getAnimations({ subtree: true })
      .filter((animation) => animation instanceof CSSTransition)
      .map((animation) => ({ animation, time: animation.currentTime }));
    for (const { animation } of moves) {
      animation.currentTime = animation.effect?.getComputedTiming().endTime ?? null;
    }
    const target = triggers.find(isShown);
    const to = target && centerOf(target);
    for (const { animation, time } of moves) animation.currentTime = time;
    if (!target || !to) return;

    // It already slides there by itself.
    const now = before.get(target);
    if (now && Math.hypot(now.x - from.x, now.y - from.y) < 1) return;

    const copy = target.cloneNode(true) as HTMLElement;
    for (const name of ["id", "data-sidebar", "data-slot"]) copy.removeAttribute(name);
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    Object.assign(copy.style, {
      left: "0",
      margin: "0",
      pointerEvents: "none",
      position: "fixed",
      right: "auto",
      top: "0",
      zIndex: "var(--layer-float)",
    });
    copy.setAttribute("aria-expanded", String(!open));
    root.append(copy);
    const origin = centerOf(copy);
    // The copy has been measured, so it has styles to change from and its icon fades like the others.
    copy.setAttribute("aria-expanded", String(open));
    root.setAttribute("data-gliding", "");
    const at = ({ x, y }: typeof from) => ({
      translate: `${x - origin.x}px ${y - origin.y}px`,
    });
    const animation = copy.animate([at(from), at(to)], {
      duration,
      easing: transitionTimingFunction,
      fill: "both",
    });
    const land = () => {
      animation.onfinish = null;
      animation.cancel();
      copy.remove();
      root.removeAttribute("data-gliding");
      flight.current = null;
    };
    animation.onfinish = land;
    flight.current = { copy, land };
  }, [open, isMobile, wrapper]);

  return React.useCallback(() => {
    const shown =
      flight.current?.copy ?? (wrapper.current && triggersIn(wrapper.current).find(isShown));
    start.current = shown ? centerOf(shown) : null;
  }, [wrapper]);
}

export function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  shortcut = SIDEBAR_KEYBOARD_SHORTCUT,
  className,
  style,
  children,
  ref,
  ...props
}: React.ComponentProps<"div"> & {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The key that opens and closes the sidebar with ⌘ or Ctrl. `false` turns it off. */
  shortcut?: string | false;
}): React.ReactElement {
  const isMobile = useMediaQuery("max-md");
  const wrapper = React.useRef<HTMLDivElement>(null);
  const [isMirrored, setMirrored] = React.useState(false);
  const [openMobile, setOpenDrawer] = React.useState(false);
  const setOpenMobile = React.useCallback((open: React.SetStateAction<boolean>) => {
    // A drawer slides from a side of the screen, so it has to know which one the text starts from.
    setMirrored(!!wrapper.current && getComputedStyle(wrapper.current).direction === "rtl");
    setOpenDrawer(open);
  }, []);

  // The server can't read the cookie, so the first client render has to match `defaultOpen`. The saved state
  // follows in the same frame, before anyone has pressed the trigger.
  const [readSaved] = React.useState(savedOpenReader);
  const saved = React.useSyncExternalStore(noopSubscribe, readSaved, () => undefined);
  const [chosen, setChosen] = React.useState<boolean>();
  const open = openProp ?? chosen ?? saved ?? defaultOpen;
  const markTrigger = useTriggerGlide(wrapper, open, isMobile);
  const setOpen = React.useCallback(
    (value: boolean | ((value: boolean) => boolean)) => {
      const openState = typeof value === "function" ? value(open) : value;
      if (openState !== open) markTrigger();
      if (setOpenProp) {
        setOpenProp(openState);
      } else {
        setChosen(openState);
      }

      if (typeof document !== "undefined") {
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${String(openState)}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
      }
    },
    [setOpenProp, open, markTrigger],
  );

  // Helper to toggle the sidebar.
  const toggleSidebar = React.useCallback(() => {
    return isMobile ? setOpenMobile((open) => !open) : setOpen((open) => !open);
  }, [isMobile, setOpen, setOpenMobile]);

  // Adds a keyboard shortcut to toggle the sidebar.
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat || isEditing(event.target)) return;
      if (event.key === shortcut && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcut, toggleSidebar]);

  // We add a state so that we can do data-state="expanded" or "collapsed".
  // This makes it easier to style the sidebar with Tailwind classes.
  const state = open ? "expanded" : "collapsed";

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      isMobile,
      open,
      openMobile,
      setOpen,
      setOpenMobile,
      state,
      toggleSidebar,
    }),
    [state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar],
  );

  const defaultProps = {
    children: <MirroredContext.Provider value={isMirrored}>{children}</MirroredContext.Provider>,
    className: cn(
      "group/sidebar-wrapper flex min-h-(--screen) w-full has-data-[variant=inset]:bg-sidebar",
      className,
    ),
    // Turns the slide off until someone opens or closes the sidebar, so a saved state shows at once.
    "data-restored": openProp === undefined && chosen === undefined ? "" : undefined,
    "data-slot": "sidebar-wrapper",
    style,
  };
  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, props),
    ref: ref ? [wrapper, ref] : wrapper,
  });

  return <SidebarContext.Provider value={contextValue}>{element}</SidebarContext.Provider>;
}

// --duration-overlay in, --duration-control out.
const variants = {
  animate: { opacity: 1, scale: 1, transition: { duration: 0.2, ease: EASE_OUT_QUINT } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15, ease: EASE_OUT_QUINT } },
  initial: { opacity: 0, scale: 0.96 },
} as const;

const readStill = () => document.documentElement.dataset.motion === "still";

export function SidebarModeAnimatedText({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const readerFocusSidebar = useSidebarReaderFocus();
  const prefersReducedMotion = useReducedMotion();

  const isStill = React.useSyncExternalStore(noopSubscribe, readStill, () => false);

  if (prefersReducedMotion || isStill) {
    return <span className={className}>{children}</span>;
  }

  return (
    <LazyMotion features={domMax}>
      <span className="inline-grid min-w-0 overflow-hidden align-middle [grid-template-areas:'stack']">
        <AnimatePresence initial={false} mode="sync">
          <m.span
            key={readerFocusSidebar ? "reader-focus" : "split-view"}
            animate="animate"
            className={cn("[grid-area:stack] min-w-0", className)}
            exit="exit"
            initial="initial"
            style={{ transformOrigin: "0 50%" }}
            variants={variants}
          >
            {children}
          </m.span>
        </AnimatePresence>
      </span>
    </LazyMotion>
  );
}

const edge = (side: "left" | "right") =>
  side === "left"
    ? "border-e-(length:--stroke-width) border-sidebar-border"
    : "border-s-(length:--stroke-width) border-sidebar-border";

const floating = "rounded-lg border border-transparent shadow-popup";

export function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  style,
  ...props
}: React.ComponentProps<"div"> & {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  /** What closing leaves: nothing, a strip of icons, or the `SidebarStrip` beside a `SidebarPanel`. */
  collapsible?: "offcanvas" | "icon" | "panel" | "none";
}): React.ReactElement {
  // One that never closes has no state to share, so it works without a provider.
  if (collapsible === "none") {
    const surface = "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground";
    const root = {
      "data-side": side,
      "data-slot": "sidebar",
      "data-variant": variant,
      style,
      ...props,
    };
    if (variant === "sidebar") {
      return (
        <div className={cn("peer", surface, edge(side), className)} {...root}>
          {children}
        </div>
      );
    }
    return (
      <div
        className={cn(
          "peer h-full w-(--sidebar-width) py-2",
          side === "left" ? "ps-2" : "pe-2",
          className,
        )}
        {...root}
      >
        <div
          className={cn(surface, "w-full", variant === "floating" && floating)}
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <CollapsibleSidebar
      className={className}
      collapsible={collapsible}
      side={side}
      style={style}
      variant={variant}
      {...props}
    >
      {children}
    </CollapsibleSidebar>
  );
}

/** The strip and the panel side by side, with room for their borders and for the margin of the looks that have one. */
const openPanel = (hasMargin: boolean) =>
  hasMargin
    ? "w-[calc(var(--sidebar-width-icon)+var(--sidebar-width)+(--spacing(2))+2px)]"
    : "w-[calc(var(--sidebar-width-icon)+var(--sidebar-width)+2px)]";

function CollapsibleSidebar({
  side,
  variant,
  collapsible,
  className,
  children,
  style,
  ...props
}: React.ComponentProps<"div"> & {
  side: "left" | "right";
  variant: "sidebar" | "floating" | "inset";
  collapsible: "offcanvas" | "icon" | "panel";
}): React.ReactElement {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();
  const isMirrored = use(MirroredContext);
  const inner = React.useRef<HTMLDivElement>(null);
  // The button to fall back on when the item that has focus is taken away.
  const fallback = React.useRef<HTMLElement | null>(null);
  const isStrip = !isMobile && state === "collapsed" && collapsible === "icon";

  // Closing hides whatever had focus, so focus moves to what stays.
  React.useLayoutEffect(() => {
    const panel = inner.current;
    const last = fallback.current;
    if (state !== "collapsed" || !panel) return;
    const focused = document.activeElement;
    const isInside = panel.contains(focused);
    if (!isInside && !(last && focused === document.body)) return;
    if (collapsible === "icon") {
      if (!isInside || focused?.getClientRects().length === 0) last?.focus();
      return;
    }
    // The strip is still there.
    if (focused?.closest("[data-sidebar=strip]")) return;
    const wrapper = panel.closest("[data-slot=sidebar-wrapper]");
    if (!wrapper) return;
    triggersIn(wrapper)
      .find((trigger) => !panel.contains(trigger))
      ?.focus();
  }, [state, collapsible]);

  const isPanel = collapsible === "panel";
  const hasMargin = variant !== "sidebar";

  if (isMobile) {
    const { "aria-label": label = "Sidebar", ...rest } = props;
    const position = (side === "left") === isMirrored ? "right" : "left";
    return (
      <Drawer onOpenChange={setOpenMobile} open={openMobile} position={position}>
        <DrawerPopup
          {...(rest as Omit<React.ComponentProps<typeof DrawerPopup>, "className" | "style">)}
          className={cn(
            "w-(--sidebar-width-mobile) bg-sidebar p-0 text-sidebar-foreground",
            className,
          )}
          data-mobile="true"
          data-sidebar="sidebar"
          data-slot="sidebar"
          position={position}
          style={style}
        >
          <DrawerHeader className="sr-only">
            <DrawerTitle>{label}</DrawerTitle>
            <DrawerDescription>Displays the mobile sidebar.</DrawerDescription>
          </DrawerHeader>
          <div className={cn("flex h-full w-full", !isPanel && "flex-col")}>{children}</div>
        </DrawerPopup>
      </Drawer>
    );
  }

  return (
    <div
      className="relative group peer hidden text-sidebar-foreground md:block"
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-side={side}
      data-slot="sidebar"
      data-state={state}
      data-variant={variant}
      style={style}
    >
      {/* This is what handles the sidebar gap on desktop */}
      <div
        className={cn(
          "relative bg-transparent transition-[width] duration-(--duration-overlay) ease-drawer in-data-restored:transition-none",
          isPanel ? openPanel(hasMargin) : "w-(--sidebar-width)",
          "group-data-[collapsible=offcanvas]:w-0",
          hasMargin
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))] group-data-[collapsible=panel]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[collapsible=panel]:w-(--sidebar-width-icon)",
        )}
        data-slot="sidebar-gap"
      />
      <div
        className={cn(
          "fixed inset-y-0 z-(--layer-float) hidden h-(--screen) transition-[inset-inline,width] duration-(--duration-overlay) ease-drawer in-data-restored:transition-none md:flex",
          isPanel ? openPanel(hasMargin) : "w-(--sidebar-width)",
          // The left is the start of the line, so a right-to-left page mirrors the sidebar with the rest.
          side === "left"
            ? "start-0 group-data-[collapsible=offcanvas]:start-[calc(var(--sidebar-width)*-1)]"
            : "end-0 group-data-[collapsible=offcanvas]:end-[calc(var(--sidebar-width)*-1)]",
          // Adjust the padding for floating and inset variants.
          hasMargin
            ? "py-2 group-data-[side=left]:ps-2 group-data-[side=right]:pe-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)] group-data-[collapsible=panel]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]"
            : cn(
                "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[collapsible=panel]:w-(--sidebar-width-icon)",
                edge(side),
              ),
          className,
        )}
        data-slot="sidebar-container"
        {...props}
      >
        <div
          // Hidden once it has slid away, so Tab and screen readers skip its links. The rail stays visible.
          // It shows again at once, so that focus can go into it.
          className={cn(
            "flex h-full w-full bg-sidebar group-data-[collapsible=offcanvas]:invisible group-data-[collapsible=offcanvas]:transition-[visibility] group-data-[collapsible=offcanvas]:duration-(--duration-overlay) in-data-restored:transition-none!",
            !isPanel && "flex-col",
            variant === "floating" && floating,
          )}
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          onBlur={() => {
            fallback.current = null;
          }}
          onFocus={(event) => {
            fallback.current =
              event.target
                .closest("[data-sidebar=menu-item]")
                ?.querySelector<HTMLElement>("[data-sidebar=menu-button]") ?? null;
          }}
          ref={inner}
        >
          <StripContext.Provider value={isStrip}>{children}</StripContext.Provider>
        </div>
      </div>
    </div>
  );
}

/**
 * A column of icons that stays when the sidebar closes. It goes in a `Sidebar` with `collapsible="panel"`, next to a
 * `SidebarPanel`. On the right, put it after the panel, so that it keeps to the edge of the screen.
 */
export function SidebarStrip({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">): React.ReactElement {
  const defaultProps = {
    className: cn(
      // `group` and `data-collapsible` give its parts the styles of a sidebar closed to icons.
      "group flex w-(--sidebar-width-icon) shrink-0 flex-col gap-2 py-2",
      // Square tiles, and a fingertip's height on touch screens.
      "**:data-[sidebar=menu-item]:[--row:--spacing(8)] **:data-[sidebar=menu-button]:[--row:inherit] **:data-[sidebar=menu-dot]:[--row:inherit] in-data-mobile:**:data-[sidebar=menu-item]:[--row:--spacing(11)] pointer-coarse:**:data-[sidebar=menu-item]:[--row:--spacing(11)]",
      className,
    ),
    "data-collapsible": "icon",
    "data-sidebar": "strip",
    "data-slot": "sidebar-strip",
  };
  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, props),
    render,
  });
  return <StripContext.Provider value={true}>{element}</StripContext.Provider>;
}

/** The part of a sidebar with `collapsible="panel"` that closes. It takes the parts that a `Sidebar` does. */
export function SidebarPanel({
  children,
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        // A lighter surface with a line towards the strip, whichever side that is on. A border would keep its width once the
        // panel has closed, and push the strip.
        "relative bg-popover before:pointer-events-none before:absolute before:inset-y-0 before:w-(--stroke-width) before:bg-sidebar-border [[data-sidebar=strip]~&]:before:start-0 has-[~[data-sidebar=strip]]:before:end-0",
        // It fills a floating card up to its rounded corners.
        "group-data-[variant=floating]:group-data-[side=left]:rounded-e-[calc(var(--radius-lg)-1px)] group-data-[variant=floating]:group-data-[side=right]:rounded-s-[calc(var(--radius-lg)-1px)]",
        // In an inset sidebar the page is the raised surface. A second one beside it would end in a hard edge.
        "group-data-[variant=inset]:bg-transparent group-data-[variant=inset]:before:hidden",
        "min-w-0 flex-1 overflow-clip group-data-[collapsible=panel]:invisible group-data-[collapsible=panel]:transition-[visibility] group-data-[collapsible=panel]:duration-(--duration-overlay) in-data-restored:transition-none!",
        className,
      )}
      data-sidebar="panel"
      data-slot="sidebar-panel"
      {...props}
    >
      {/* It keeps its width, so nothing wraps again while the panel slides. */}
      <div className="flex h-full w-(--sidebar-width) flex-col in-data-mobile:w-full">
        {children}
      </div>
    </div>
  );
}

export function SidebarTrigger({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>): React.ReactElement {
  const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
  const focusedIn = React.useRef<Element | null>(null);

  // A page can swap this for the trigger inside the sidebar once it opens. Focus then goes with it.
  React.useLayoutEffect(
    () => () => {
      const wrapper = focusedIn.current;
      if (!wrapper) return;
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        wrapper.querySelector<HTMLElement>("[data-sidebar=trigger]")?.focus();
      });
    },
    [],
  );

  return (
    <Button
      aria-expanded={isMobile ? openMobile : open}
      className={cn("group/trigger in-data-gliding:not-aria-hidden:[&_svg]:invisible", className)}
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        toggleSidebar();
      }}
      size="icon"
      variant="ghost"
      {...props}
      onBlur={(event) => {
        focusedIn.current = null;
        props.onBlur?.(event);
      }}
      onFocus={(event) => {
        focusedIn.current = event.currentTarget.closest("[data-slot=sidebar-wrapper]");
        props.onFocus?.(event);
      }}
    >
      {/* The icons differ only in the line, so one fades over the other and the frame never dims. */}
      <span className="grid place-items-center opacity-(--opacity-icon) in-data-restored:*:transition-none *:[grid-area:1/1] rtl:-scale-x-100">
        <SidebarLeftHiddenIcon className="opacity-100 transition-opacity duration-0 group-aria-expanded/trigger:opacity-0 group-aria-expanded/trigger:delay-(--duration-control)" />
        <SidebarLeftIcon className="opacity-0 transition-opacity duration-(--duration-control) ease-out-quint group-aria-expanded/trigger:opacity-100" />
      </span>
      <span className="sr-only">Toggle Sidebar</span>
    </Button>
  );
}

/**
 * The trigger to put on the page when the sidebar holds the main one. It shows on small screens and while the sidebar is
 * closed. The content after it slides over as it comes and goes. Space it with `className`, such as `me-3`, rather than
 * with a gap, which would stay when it leaves.
 */
export function SidebarPageTrigger({
  className,
  ...props
}: React.ComponentProps<typeof SidebarTrigger>): React.ReactElement {
  const { isMobile, open } = useSidebar();
  const slot = React.useRef<HTMLDivElement>(null);
  const isAway = open && !isMobile;

  React.useLayoutEffect(() => {
    const wrapper = slot.current?.closest("[data-slot=sidebar-wrapper]");
    if (!isAway || !wrapper || !slot.current?.contains(document.activeElement)) return;
    triggersIn(wrapper)
      .find((trigger) => !slot.current?.contains(trigger))
      ?.focus();
  }, [isAway]);

  return (
    <div
      className={cn(
        "grid shrink-0 transition-[grid-template-columns] duration-(--duration-overlay) ease-drawer in-data-restored:transition-none",
        isAway ? "invisible grid-cols-[0fr]" : "grid-cols-[1fr]",
      )}
      data-slot="sidebar-page-trigger"
      ref={slot}
    >
      <div className="flex min-w-0">
        <SidebarTrigger className={className} {...props} />
      </div>
    </div>
  );
}

export function SidebarRail({
  className,
  ...props
}: React.ComponentProps<"button">): React.ReactElement {
  const { toggleSidebar } = useSidebar();

  return (
    <button
      aria-label="Toggle Sidebar"
      className={cn(
        "visible absolute inset-y-0 z-(--layer-float) hidden w-4 cursor-pointer transition-[background-color,opacity] duration-(--duration-control) ease-out-quint after:absolute after:inset-y-0 after:start-1/2 after:w-0.5 group-data-[side=left]:-end-2 group-data-[side=right]:-start-2 sm:flex",
        // The line shows where to press once the sidebar is closed. An open one has its own edge there.
        "hover:group-data-[state=collapsed]:after:bg-sidebar-border hover:group-data-[collapsible=offcanvas]:bg-sidebar group-data-[collapsible=offcanvas]:after:start-full",
        className,
      )}
      data-sidebar="rail"
      data-slot="sidebar-rail"
      onClick={toggleSidebar}
      tabIndex={-1}
      title="Toggle Sidebar"
      type="button"
      {...props}
    />
  );
}

export function SidebarInset({
  className,
  ...props
}: React.ComponentProps<"main">): React.ReactElement {
  return (
    <main
      className={cn(
        "relative flex w-full flex-1 flex-col bg-background transition-none",
        "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:border-sidebar-border md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:supports-[-webkit-touch-callout:none]:rounded-3xl md:peer-data-[variant=inset]:ms-0 md:peer-data-[variant=inset]:peer-data-[collapsible=offcanvas]:ms-2",
        // A sidebar on the right comes after the page.
        "md:has-[~[data-variant=inset]]:m-2 md:has-[~[data-variant=inset]]:border md:has-[~[data-variant=inset]]:border-sidebar-border md:has-[~[data-variant=inset]]:rounded-2xl md:has-[~[data-variant=inset]]:supports-[-webkit-touch-callout:none]:rounded-3xl md:has-[~[data-variant=inset]]:me-0 md:has-[~[data-variant=inset][data-collapsible=offcanvas]]:me-2",
        className,
      )}
      data-slot="sidebar-inset"
      {...props}
    />
  );
}

export function SidebarInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>): React.ReactElement {
  return (
    <Input
      className={cn(
        "h-8 w-full bg-background group-data-[reader-focus-sidebar=true]/sidebar-wrapper:h-10 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6",
        "group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-3",
        className,
      )}
      data-sidebar="input"
      data-slot="sidebar-input"
      {...props}
    />
  );
}

export function SidebarHeader({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 px-2 py-0.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:gap-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:py-0.75",
        className,
      )}
      data-sidebar="header"
      data-slot="sidebar-header"
      {...props}
    />
  );
}

export function SidebarFooter({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 px-2 py-0.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:gap-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:py-0.75",
        className,
      )}
      data-sidebar="footer"
      data-slot="sidebar-footer"
      {...props}
    />
  );
}

export function SidebarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>): React.ReactElement {
  return (
    <Separator
      className={cn(
        "mx-2 bg-sidebar-border data-[orientation=horizontal]:w-auto in-data-[sidebar=content]:mt-6",
        className,
      )}
      data-sidebar="separator"
      data-slot="sidebar-separator"
      {...props}
    />
  );
}

/**
 * The part that scrolls. It fades at each end that has more to scroll to, and an item reached with the keyboard stops
 * clear of the fade. Its scrollbar shows only while it is in use, once the app calls `trackScrolling`. Pass
 * `render={<nav aria-label="Main" />}` when it holds links.
 */
export function SidebarContent({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">): React.ReactElement {
  const [trail] = React.useState<{ top?: number }>(() => ({}));
  const defaultProps = {
    className: cn(
      "min-h-0 flex-1 scroll-py-(--fade) overflow-x-hidden overflow-y-auto overscroll-contain py-2 [--fade:min(6rem,20%)] scroll-mask-y-edge-(length:--fade) contrast-more:[--fade:0px] forced-colors:[--fade:0px] group-data-[collapsible=icon]:[scrollbar-width:none]",
      className,
    ),
    "data-scrollbar": "fade",
    "data-sidebar": "content",
    "data-slot": "sidebar-content",
  };

  const content = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, props),
    render,
  });

  return <TrailContext.Provider value={trail}>{content}</TrailContext.Provider>;
}

export function SidebarGroup({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "relative flex w-full min-w-0 flex-col px-2 not-first:mt-6 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5",
        className,
      )}
      data-sidebar="group"
      data-slot="sidebar-group"
      {...props}
    />
  );
}

export function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">): React.ReactElement {
  const defaultProps = {
    className: cn(
      "mb-1 flex min-h-4 shrink-0 items-center rounded-lg px-2 text-sidebar-foreground text-xs outline-hidden ring-sidebar-ring transition-opacity in-data-restored:transition-none duration-(--duration-control) ease-out-quint motion-reduce:transition-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-inset group-data-[reader-focus-sidebar=true]/sidebar-wrapper:min-h-8.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-sm group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-5 [&>svg]:size-4 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[&>svg]:size-4.5 [&>svg]:shrink-0",
      // It keeps its height, so the icons below stay where they were.
      "group-data-[collapsible=icon]:overflow-hidden group-data-[collapsible=icon]:whitespace-nowrap group-data-[collapsible=icon]:opacity-0",
      className,
    ),
    "data-sidebar": "group-label",
    "data-slot": "sidebar-group-label",
  };

  return useRender({
    defaultTagName: "div",
    props: mergeProps(defaultProps, props),
    render,
  });
}

export function SidebarGroupAction({
  className,
  render,
  ...props
}: useRender.ComponentProps<"button">): React.ReactElement {
  const defaultProps = {
    className: cn(
      "absolute -top-1 end-2.5 flex aspect-square w-6 items-center justify-center rounded-lg p-0 text-sidebar-foreground outline-hidden ring-sidebar-ring transition-transform hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-inset [&>svg:not([class*='size-'])]:size-4 [&>svg]:shrink-0",
      // A fingertip's height on touch, all of it above the first item.
      "after:absolute after:-inset-x-2.5 after:-top-5 after:bottom-0 after:hidden in-data-mobile:after:block pointer-coarse:after:block",
      // Two actions sit side by side, in the order they are written.
      "has-[~[data-sidebar=group-action]]:end-9.5 in-data-mobile:has-[~[data-sidebar=group-action]]:end-13.5 pointer-coarse:has-[~[data-sidebar=group-action]]:end-13.5",
      "group-data-[collapsible=icon]:hidden",
      className,
    ),
    "data-sidebar": "group-action",
    "data-slot": "sidebar-group-action",
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps(defaultProps, props),
    render,
  });
}

export function SidebarGroupContent({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "w-full text-sm transition-none group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6",
        className,
      )}
      data-sidebar="group-content"
      data-slot="sidebar-group-content"
      {...props}
    />
  );
}

export function SidebarMenu({
  className,
  ...props
}: React.ComponentProps<"ul">): React.ReactElement {
  return (
    <ul
      className={cn("flex w-full min-w-0 flex-col", className)}
      data-sidebar="menu"
      data-slot="sidebar-menu"
      {...props}
    />
  );
}

/** How long the pointer may be off an item before its sub-items close, so that it can cross the gap to them. */
const LEAVE_DELAY = 200;

export function SidebarMenuItem({
  children,
  className,
  onClickCapture,
  onKeyDown,
  onPointerDownCapture,
  onPointerEnter,
  onPointerLeave,
  ref,
  ...props
}: React.ComponentProps<"li">): React.ReactElement {
  const isStrip = use(StripContext);
  const own = React.useRef<HTMLLIElement>(null);
  const [hasSub, setHasSub] = React.useState(false);
  const [hasCurrent, setHasCurrent] = React.useState(false);
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  const [openedBy, setOpenedBy] = React.useState<"hover" | "press">();
  const [name, setName] = React.useState("");
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const isTouch = React.useRef(false);
  const opensSub = isStrip && hasSub;
  const isOpen = opensSub && openedBy !== undefined;

  React.useEffect(() => () => clearTimeout(timer.current), []);

  const getButton = () =>
    own.current?.querySelector<HTMLElement>(":scope > [data-sidebar=menu-button]") ?? null;
  const open = (by: "hover" | "press") => {
    clearTimeout(timer.current);
    setName(getButton()?.textContent ?? "");
    setOpenedBy(by);
  };

  const context = React.useMemo<ItemContextProps>(
    () => ({ container, hasCurrent, hasSub, isOpen, setHasCurrent, setHasSub }),
    [container, hasCurrent, hasSub, isOpen],
  );

  const content = (
    <ItemContext.Provider value={context}>
      {children}
      {opensSub && (
        <Popover
          onOpenChange={(next, details) => {
            // A press on the item is for the item to handle.
            if (own.current?.contains(details.event.target as Node)) details.cancel();
            else if (!next) setOpenedBy(undefined);
          }}
          open={isOpen}
        >
          <PopoverPopup
            align="start"
            anchor={getButton}
            aria-label={name}
            className="w-56 **:data-[slot=popover-viewport]:p-2"
            initialFocus={openedBy === "press"}
            onClick={(event) => {
              if ((event.target as Element).closest("a")) setOpenedBy(undefined);
            }}
            side="right"
            sideOffset={12}
          >
            <p className="mb-1 px-4 text-muted-foreground text-xs">{name}</p>
            <div ref={setContainer} />
          </PopoverPopup>
        </Popover>
      )}
    </ItemContext.Provider>
  );

  const handlers = {
    onClickCapture: (event: React.MouseEvent<HTMLLIElement>) => {
      onClickCapture?.(event);
      const button = getButton();
      if (!opensSub || !button?.contains(event.target as Node)) return;
      const isPageLink = button.matches("a[href]");
      // A link goes to its page. A finger can't hover, so its first tap opens the sub-items instead.
      if (isPageLink && (!isTouch.current || isOpen)) return;
      if (isPageLink) {
        event.preventDefault();
        event.stopPropagation();
      }
      open("press");
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLLIElement>) => {
      onKeyDown?.(event);
      const button = getButton();
      if (!opensSub || !button || event.target !== button) return;
      const isMirrored = getComputedStyle(button).direction === "rtl";
      if (event.key !== (isMirrored ? "ArrowLeft" : "ArrowRight")) return;
      event.preventDefault();
      open("press");
    },
    onPointerDownCapture: (event: React.PointerEvent<HTMLLIElement>) => {
      onPointerDownCapture?.(event);
      isTouch.current = event.pointerType === "touch";
    },
    onPointerEnter: (event: React.PointerEvent<HTMLLIElement>) => {
      onPointerEnter?.(event);
      if (!opensSub || event.pointerType === "touch") return;
      if (isOpen) clearTimeout(timer.current);
      else open("hover");
    },
    onPointerLeave: (event: React.PointerEvent<HTMLLIElement>) => {
      onPointerLeave?.(event);
      if (openedBy !== "hover") return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setOpenedBy(undefined), LEAVE_DELAY);
    },
  };
  return useRender({
    defaultTagName: "li",
    props: {
      className: cn("group/menu-item relative", className),
      "data-sidebar": "menu-item",
      "data-slot": "sidebar-menu-item",
      ...props,
      ...handlers,
      children: content,
    },
    ref: ref ? [own, ref] : own,
  });
}

function isLink(render: useRender.ComponentProps<"button">["render"]): boolean {
  return (
    React.isValidElement<{ href?: string }>(render) && (render.type === "a" || !!render.props.href)
  );
}

export function SidebarMenuButton({
  isActive = false,
  activeAdornment,
  endAdornment,
  variant = "default",
  size = "default",
  tooltip,
  className,
  render,
  ...props
}: useRender.ComponentProps<"button"> & {
  isActive?: boolean;
  activeAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
  tooltip?: string | React.ComponentProps<typeof TooltipPopup>;
} & VariantProps<typeof sidebarMenuButtonVariants>): React.ReactElement {
  const isStrip = use(StripContext);
  const item = use(ItemContext);
  const opensSub = isStrip && !!item?.hasSub;
  const isWithin = isStrip && !!item?.hasCurrent;

  const resolvedAdornment = isActive && activeAdornment ? activeAdornment : endAdornment;

  const content = (
    <>
      {(isActive || isWithin) && variant === "default" && <SidebarMarker />}
      {props.children}
      {resolvedAdornment && (
        <span className="ms-auto shrink-0 group-data-[collapsible=icon]:hidden">
          {resolvedAdornment}
        </span>
      )}
    </>
  );

  const defaultProps = {
    className: cn(sidebarMenuButtonVariants({ size, variant }), className),
    "aria-current": isActive && isLink(render) ? ("page" as const) : undefined,
    "data-active": isActive,
    "data-sidebar": "menu-button",
    "data-size": size,
    "data-slot": "sidebar-menu-button",
    "data-within": isWithin ? "" : undefined,
  };

  const buttonProps = mergeProps<"button">(defaultProps, {
    ...props,
    ...(opensSub && { "aria-expanded": item.isOpen, "aria-haspopup": "dialog" }),
    children: content,
  });

  const buttonElement = useRender({
    defaultTagName: "button",
    props: buttonProps,
    render,
  });

  return (
    // Sub-items that open beside it are already under its name.
    <NameTooltip isDisabled={opensSub} tooltip={tooltip}>
      {buttonElement}
    </NameTooltip>
  );
}

export function SidebarMenuAction({
  className,
  showOnHover = false,
  render,
  ...props
}: useRender.ComponentProps<"button"> & {
  showOnHover?: boolean;
}): React.ReactElement {
  const defaultProps = {
    className: cn(
      centeredInRow,
      "absolute end-0.5 flex aspect-square w-6 items-center justify-center rounded-lg p-0 text-sidebar-foreground outline-hidden ring-sidebar-ring transition-transform hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-(length:--focus-ring-width) peer-hover/menu-button:text-sidebar-accent-foreground [&>svg:not([class*='size-'])]:size-4 [&>svg]:shrink-0",
      "after:absolute after:-inset-2.5 after:hidden in-data-mobile:after:block pointer-coarse:after:block",
      "group-data-[collapsible=icon]:hidden",
      showOnHover &&
        "group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 data-popup-open:opacity-100 peer-data-[active=true]/menu-button:text-sidebar-accent-foreground [@media(hover:hover)]:not-in-data-mobile:opacity-0",
      className,
    ),
    "data-sidebar": "menu-action",
    "data-slot": "sidebar-menu-action",
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}

export function SidebarMenuBadge({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        centeredInRow,
        "pointer-events-none absolute end-2 group-has-[>[data-sidebar=menu-action]]/menu-item:end-8 flex h-5 min-w-5 select-none items-center justify-center rounded-(--corner-full) bg-sidebar-foreground/10 px-1.5 font-semibold text-(length:--text-xs-plus) text-sidebar-accent-foreground leading-4 tabular-nums transition-[background-color,color,opacity,transform] duration-(--duration-control) ease-out-quint motion-reduce:transition-none group-data-[reader-focus-sidebar=true]/sidebar-wrapper:end-2.5 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:h-6 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:min-w-6 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-sm-minus group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-4.5",
        "group-data-[collapsible=icon]:hidden",
        className,
      )}
      data-sidebar="menu-badge"
      data-slot="sidebar-menu-badge"
      {...props}
    />
  );
}

/** A dot on the icon of an item that has something new. It shows in a strip of icons too, where a badge doesn't fit. */
export function SidebarMenuDot({
  className,
  label,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  /** What the dot means, for screen readers: "New alerts". */
  label: string;
}): React.ReactElement {
  return (
    <span
      className={cn(
        centeredInRow,
        "pointer-events-none absolute start-5 size-1.5 -translate-y-[calc(50%+--spacing(1.75))] rounded-(--corner-full) bg-destructive forced-colors:bg-[Highlight]",
        className,
      )}
      data-sidebar="menu-dot"
      data-slot="sidebar-menu-dot"
      {...props}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function SidebarMenuSkeleton({
  className,
  showIcon = false,
  ...props
}: React.ComponentProps<"div"> & {
  showIcon?: boolean;
}): React.ReactElement {
  // Between 50 and 90%, and the same on the server and in the browser.
  const id = React.useId();
  const width = `${50 + ([...id].reduce((sum, letter) => sum + letter.charCodeAt(0) * 17, 0) % 41)}%`;

  return (
    <div
      className={cn(
        "flex h-(--control-xs) items-center gap-2 rounded-lg px-2 in-data-mobile:h-11 pointer-coarse:h-11 transition-none group-data-[reader-focus-sidebar=true]/sidebar-wrapper:h-9 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:gap-2.25 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:px-2.5",
        className,
      )}
      data-sidebar="menu-skeleton"
      data-slot="sidebar-menu-skeleton"
      {...props}
    >
      {showIcon && <Skeleton className="size-4 rounded-lg" data-sidebar="menu-skeleton-icon" />}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={
          {
            "--skeleton-width": width,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

export function SidebarMenuSub({
  className,
  ...props
}: React.ComponentProps<"ul">): React.ReactElement {
  const isStrip = use(StripContext);
  const item = use(ItemContext);
  const isNested = use(NestedContext);
  const setHasSub = item?.setHasSub;
  const container = isStrip && !isNested ? item?.container : null;

  React.useLayoutEffect(() => {
    if (isNested || !setHasSub) return;
    setHasSub(true);
    return () => setHasSub(false);
  }, [isNested, setHasSub]);

  const list = (
    <NestedContext.Provider value={true}>
      <ul
        className={cn(
          "flex min-w-0 flex-col",
          !container &&
            "ms-3.5 translate-x-px border-sidebar-border border-s group-data-[reader-focus-sidebar=true]/sidebar-wrapper:ms-3.75 rtl:-translate-x-px",
          "group-data-[collapsible=icon]:hidden",
          className,
        )}
        data-sidebar="menu-sub"
        data-slot="sidebar-menu-sub"
        {...props}
      />
    </NestedContext.Provider>
  );
  return container ? createPortal(list, container) : list;
}

export function SidebarMenuSubItem({
  className,
  ...props
}: React.ComponentProps<"li">): React.ReactElement {
  return (
    <li
      className={cn("group/menu-sub-item relative", className)}
      data-sidebar="menu-sub-item"
      data-slot="sidebar-menu-sub-item"
      {...props}
    />
  );
}

export function SidebarMenuSubButton({
  size = "md",
  isActive = false,
  className,
  render,
  ...props
}: useRender.ComponentProps<"a"> & {
  size?: "sm" | "md";
  isActive?: boolean;
}): React.ReactElement {
  const setHasCurrent = use(ItemContext)?.setHasCurrent;
  React.useLayoutEffect(() => {
    if (!isActive || !setHasCurrent) return;
    setHasCurrent(true);
    return () => setHasCurrent(false);
  }, [isActive, setHasCurrent]);

  const defaultProps = {
    className: cn(
      "relative flex min-h-(--row) py-[calc((var(--row)-1lh)/2)] [--row:var(--control-xs)] in-data-mobile:[--row:--spacing(11)] pointer-coarse:[--row:--spacing(11)] group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[--row:--spacing(8.5)] min-w-0 -translate-x-px rtl:translate-x-px items-center gap-2 overflow-x-clip rounded-lg ps-4.25 pe-2 text-sidebar-foreground outline-hidden ring-sidebar-ring transition-[background-color,color,opacity,transform] duration-(--duration-control) ease-out-quint motion-reduce:transition-none hover:text-sidebar-accent-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-inset active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-(--opacity-disabled) aria-disabled:pointer-events-none aria-disabled:opacity-(--opacity-disabled) group-data-[reader-focus-sidebar=true]/sidebar-wrapper:gap-2.25 [&>span:last-child]:truncate in-data-mobile:[&>span:last-child]:whitespace-normal pointer-coarse:[&>span:last-child]:whitespace-normal [&>svg:not([class*='size-'])]:size-4 group-data-[reader-focus-sidebar=true]/sidebar-wrapper:[&>svg:not([class*='size-'])]:size-4.5 [&>svg]:shrink-0",
      "data-[active=true]:text-sidebar-accent-foreground",
      size === "sm" &&
        "text-xs group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-sm group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-5",
      size === "md" &&
        "text-sm in-data-mobile:text-ui group-data-[reader-focus-sidebar=true]/sidebar-wrapper:text-base group-data-[reader-focus-sidebar=true]/sidebar-wrapper:leading-6",
      "group-data-[collapsible=icon]:hidden",
      className,
    ),
    "aria-current": isActive && (!render || isLink(render)) ? ("page" as const) : undefined,
    "data-active": isActive,
    "data-sidebar": "menu-sub-button",
    "data-size": size,
    "data-slot": "sidebar-menu-sub-button",
  };

  const button = useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(defaultProps, {
      ...props,
      children: (
        <>
          {isActive && <SidebarMarker />}
          {props.children}
        </>
      ),
    }),
    render,
  });

  return <NameTooltip>{button}</NameTooltip>;
}
