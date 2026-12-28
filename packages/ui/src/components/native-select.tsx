import type { ComponentProps } from "react";
import { ChevronDownIcon } from "@compose/symbols";
import { cn } from "../lib/utils";

type NativeSelectProps = Omit<ComponentProps<"select">, "multiple" | "size"> & {
  size?: "default" | "xl";
};

export function NativeSelect({ className, size = "default", ...props }: NativeSelectProps) {
  return (
    <span className={cn("relative inline-flex min-w-0", className)}>
      <select
        {...props}
        data-slot="native-select"
        className={cn(
          "w-full min-w-0 appearance-none truncate rounded-lg border border-(--field-edge) bg-field enabled:pointer-fine:hover:[--field:var(--field-hover)] ps-[calc(--spacing(3)-var(--stroke-width))] pe-8 text-base text-foreground outline-none transition-[background-color] duration-(--duration-control) ease-out-quint focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring aria-invalid:focus-visible:ring-destructive-foreground pointer-focus:focus-visible:ring-(length:--focus-wash-width) pointer-focus:focus-visible:ring-focus-wash focus-visible:bg-field-focus aria-invalid:bg-destructive/8 aria-invalid:focus-visible:bg-destructive/12 disabled:pointer-events-none disabled:opacity-(--opacity-disabled) motion-reduce:transition-none sm:text-sm pointer-coarse:text-base forced-colors:appearance-auto forced-colors:pe-3",
          size === "xl" ? "h-(--control-xl)" : "h-(--control-md) sm:h-(--control-sm)",
        )}
      />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute end-2 top-1/2 size-4.5 -translate-y-1/2 sm:size-4 text-muted-foreground forced-colors:hidden [&_path]:[stroke-width:var(--icon-stroke)]"
      />
    </span>
  );
}
