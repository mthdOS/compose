import { Meter } from "@compose/ui/components/meter";

export default function MeterDemo() {
  return (
    <div className="flex w-full max-w-72 flex-col gap-2 text-sm">
      <span className="flex justify-between gap-4">
        Storage <span className="shrink-0 text-muted-foreground tabular-nums">40 of 100 GB</span>
      </span>
      <Meter aria-label="Storage used" value={40} />
    </div>
  );
}
