import { Separator } from "@compose/ui/components/separator";

export default function SeparatorDemo() {
  return (
    <div className="flex h-5 items-center gap-4 text-sm">
      Edited today
      <Separator orientation="vertical" />4 min read
    </div>
  );
}
