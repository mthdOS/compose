import { PlusIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";

const SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg", "icon-xl"] as const;

export default function ButtonIconOnly() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {SIZES.map((size) => (
        <Button aria-label="Add a task" key={size} size={size} variant="raised">
          <PlusIcon />
        </Button>
      ))}
    </div>
  );
}
