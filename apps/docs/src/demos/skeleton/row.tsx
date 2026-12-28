import { Skeleton } from "@compose/ui/components/skeleton";

export default function SkeletonRow() {
  return (
    <div aria-busy="true" className="flex w-full max-w-72 items-center gap-3">
      <Skeleton className="size-10 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  );
}
