"use client";

import { Field as FieldPrimitive } from "@base-ui/react/field";
import { mergeProps } from "@base-ui/react/merge-props";
import type * as React from "react";
import { cn } from "../lib/utils";
import { controlVariants } from "./input";

export type TextareaProps = React.ComponentPropsWithoutRef<"textarea"> &
  React.RefAttributes<HTMLTextAreaElement> & {
    size?: "sm" | "default" | "lg" | number;
    unstyled?: boolean;
  };

/**
 * Grows with its text, then scrolls inside. The frame sets the limit, so a height class or a flex container that is
 * full holds back the typed text and the resize handle alike. That takes a grid: a percentage height inside a flex
 * frame counts for nothing until the frame itself has a set height.
 */
export function Textarea({
  className,
  size = "default",
  unstyled = false,
  ref,
  ...props
}: TextareaProps): React.ReactElement {
  return (
    <span
      className={
        cn(
          !unstyled && [
            controlVariants({ state: "child" }),
            "inline-grid max-h-(--textarea-height-max) min-h-18 grid-rows-[minmax(0,1fr)] max-sm:min-h-21 print:max-h-none",
            size === "sm" && "min-h-17 max-sm:min-h-20",
            size === "lg" && "min-h-19 max-sm:min-h-22",
          ],
          className,
        ) || undefined
      }
      data-size={size}
      data-slot="textarea-control"
    >
      <FieldPrimitive.Control
        ref={ref}
        value={props.value}
        defaultValue={props.defaultValue}
        disabled={props.disabled}
        id={props.id}
        name={props.name}
        render={(defaultProps: React.ComponentProps<"textarea">) => (
          <textarea
            className={cn(
              "field-sizing-content max-h-full min-h-17.5 w-full scroll-py-1.5 rounded-[inherit] px-[calc(--spacing(3)-var(--stroke-width))] py-[calc(--spacing(1.5)-var(--stroke-width))] outline-none max-sm:min-h-20.5",
              size === "sm" &&
                "min-h-16.5 px-[calc(--spacing(2.5)-var(--stroke-width))] py-[calc(--spacing(1)-var(--stroke-width))] max-sm:min-h-19.5",
              size === "lg" &&
                "min-h-18.5 py-[calc(--spacing(2)-var(--stroke-width))] max-sm:min-h-21.5",
            )}
            data-slot="textarea"
            {...mergeProps(defaultProps, props)}
          />
        )}
      />
    </span>
  );
}

export { FieldPrimitive };
