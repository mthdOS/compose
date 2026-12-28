import { Skeleton } from "@compose/ui/components/skeleton";

export default function SkeletonShapes() {
  return (
    <div aria-busy="true" className="flex items-center gap-4">
      <Skeleton className="size-12" />
      <Skeleton className="h-12 w-24" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}
