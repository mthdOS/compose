"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as React from "react";
import { cn } from "../lib/utils";

type SegmentedControlSize = "default" | "lg" | "sm";

const segmentedControlItemSizeClassNames: Record<SegmentedControlSize, string> = {
  default:
    "h-[calc(var(--control-md)-2*--spacing(0.5))] px-[calc(--spacing(2.5)-var(--stroke-width))] sm:h-[calc(var(--control-sm)-2*--spacing(0.5))]",
  lg: "h-[calc(var(--control-lg)-2*--spacing(0.5))] px-[calc(--spacing(3)-var(--stroke-width))] sm:h-[calc(var(--control-md)-2*--spacing(0.5))]",
  sm: "h-[calc(var(--control-sm)-2*--spacing(0.5))] px-[calc(--spacing(2)-var(--stroke-width))] sm:h-[calc(var(--control-xs)-2*--spacing(0.5))]",
};

const pillTabSizeClassNames: Record<SegmentedControlSize, string> = {
  default: "h-(--control-md) px-4 sm:h-(--control-sm)",
  lg: "h-(--control-lg) px-5 sm:h-(--control-md)",
  sm: "h-(--control-sm) px-3 sm:h-(--control-xs)",
};

const segmentedControlItemLayoutClassName =
  "gap-1.5 [&_svg:not([class*='opacity-'])]:opacity-(--opacity-icon) [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg:not([class*='mx-'])]:-mx-0.5 [&_svg]:shrink-0 [&_svg]:[stroke-width:var(--icon-stroke)] [&_svg]:[font-weight:var(--icon-weight)]";

export type TabsVariant = "pill" | "segmented" | "underline";
export type TabsSize = SegmentedControlSize;

interface TabsListContextValue {
  size: TabsSize;
  variant: TabsVariant;
}

const TabsListContext = React.createContext<TabsListContextValue>({
  size: "default",
  variant: "pill",
});

export function Tabs({ className, ...props }: TabsPrimitive.Root.Props): React.ReactElement {
  return (
    <TabsPrimitive.Root
      className={cn("flex flex-col gap-2 data-[orientation=vertical]:flex-row", className)}
      data-slot="tabs"
      {...props}
    />
  );
}

export function TabsList({
  variant = "pill",
  size = "default",
  className,
  children,
  ...props
}: TabsPrimitive.List.Props & {
  size?: TabsSize;
  variant?: TabsVariant;
}): React.ReactElement {
  const contextValue = React.useMemo(() => ({ size, variant }), [size, variant]);

  return (
    <TabsListContext.Provider value={contextValue}>
      <TabsPrimitive.List
        className={cn(
          "relative z-0 flex w-fit items-center justify-center text-muted-foreground",
          "data-[orientation=vertical]:flex-col",
          variant === "pill"
            ? "inline-flex gap-0 rounded-(--corner-pill) border border-(--field-edge) bg-muted p-1"
            : variant === "segmented"
              ? "gap-x-0.5 rounded-lg border border-(--field-edge) bg-muted p-0.5 text-muted-foreground"
              : "data-[orientation=vertical]:px-1 data-[orientation=horizontal]:py-1 *:data-[slot=tabs-tab]:hover:bg-accent",
          className,
        )}
        data-size={size}
        data-slot="tabs-list"
        data-variant={variant}
        {...props}
      >
        {children}
        <TabsPrimitive.Indicator
          className={cn(
            "absolute bottom-0 left-0 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) -translate-y-(--active-tab-bottom) transition-[width,translate] duration-(--duration-overlay) ease-in-out-quart motion-reduce:transition-none",
            variant === "underline"
              ? "z-10 bg-primary data-[orientation=horizontal]:h-0.5 data-[orientation=vertical]:w-0.5 data-[orientation=vertical]:-translate-x-px data-[orientation=horizontal]:translate-y-px"
              : variant === "pill"
                ? "-z-1 rounded-[max(0px,calc(var(--corner-pill)-0.25rem-var(--stroke-width)))] bg-background shadow-sm/8 dark:bg-input"
                : "-z-1 rounded-md bg-background shadow-sm/5 dark:bg-input",
          )}
          data-slot="tab-indicator"
          renderBeforeHydration
        />
      </TabsPrimitive.List>
    </TabsListContext.Provider>
  );
}

export function TabsTab({
  className,
  size,
  ...props
}: TabsPrimitive.Tab.Props & {
  size?: TabsSize;
}): React.ReactElement {
  const context = React.useContext(TabsListContext);
  const resolvedSize = size ?? context.size;
  const variant = context.variant;

  return (
    <TabsPrimitive.Tab
      className={cn(
        "relative flex cursor-pointer items-center justify-center whitespace-nowrap font-medium outline-none transition-colors data-disabled:pointer-events-none data-disabled:opacity-(--opacity-disabled)",
        variant === "pill"
          ? cn(
              "z-[1] select-none rounded-[max(0px,calc(var(--corner-pill)-0.25rem-var(--stroke-width)))] text-base text-muted-foreground hover:text-foreground/70 data-active:text-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring focus-visible:ring-offset-(length:--focus-ring-offset) focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-(--opacity-disabled)",
              pillTabSizeClassNames[resolvedSize],
            )
          : cn(
              "shrink-0 grow rounded-md border border-transparent text-base hover:text-foreground focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring data-[orientation=vertical]:w-full data-[orientation=vertical]:justify-start data-active:text-foreground sm:text-sm",
              segmentedControlItemLayoutClassName,
              segmentedControlItemSizeClassNames[resolvedSize],
            ),
        className,
      )}
      data-size={resolvedSize}
      data-slot="tabs-tab"
      {...props}
    />
  );
}

export function TabsPanel({ className, ...props }: TabsPrimitive.Panel.Props): React.ReactElement {
  return (
    <TabsPrimitive.Panel
      className={cn(
        // Base UI keeps the closing panel for a frame or two, which would stack it under the new one.
        "flex-1 outline-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring data-ending-style:hidden",
        className,
      )}
      data-slot="tabs-content"
      {...props}
    />
  );
}

export { TabsPrimitive, TabsTab as TabsTrigger, TabsPanel as TabsContent };
