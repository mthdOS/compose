import { Skeleton } from "@compose/ui/components/skeleton";

export default function SkeletonDemo() {
  return (
    <div aria-busy="true" className="flex w-full max-w-72 flex-col gap-2">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}
