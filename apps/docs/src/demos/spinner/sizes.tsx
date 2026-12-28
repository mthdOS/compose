import { Spinner } from "@compose/ui/components/spinner";

export default function SpinnerSizes() {
  return (
    <div className="flex items-center gap-5 text-muted-foreground">
      <Spinner aria-label="Loading, small" className="size-4" />
      <Spinner aria-label="Loading, medium" className="size-6" />
      <Spinner aria-label="Loading, large" className="size-8" />
    </div>
  );
}
