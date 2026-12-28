import { ArrowRightIcon, PlusIcon } from "@compose/symbols";
import { Button } from "@compose/ui/components/button";

export default function ButtonWithIcon() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button>
        <PlusIcon /> Leading icon
      </Button>
      <Button variant="secondary">
        Trailing icon <ArrowRightIcon />
      </Button>
    </div>
  );
}
