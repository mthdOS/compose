/* oxlint-disable react-doctor/only-export-components */
"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type React from "react";
import { cn } from "../lib/utils";

/**
 * The type and alignment of a label. The negative margin takes back the room the line height adds, so one
 * line stays as tall as its type. A checkbox, radio or switch inside lines up with the first line.
 */
export const labelClass =
  "-my-0.5 inline-flex items-center gap-2 font-medium text-base/5.5 text-foreground has-[[role=checkbox],[role=radio],[role=switch]]:items-start has-[[role=switch]]:my-0 sm:text-sm/5 sm:has-[[role=switch]]:-my-px **:[[role=checkbox],[role=radio]]:my-0.5 sm:**:[[role=switch]]:my-px";

export function Label({
  className,
  render,
  ...props
}: useRender.ComponentProps<"label">): React.ReactElement {
  const defaultProps = {
    className: cn(labelClass, className),
    "data-slot": "label",
  };

  return useRender({
    defaultTagName: "label",
    props: mergeProps<"label">(defaultProps, props),
    render,
  });
}
