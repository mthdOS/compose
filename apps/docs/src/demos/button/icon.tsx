import { ArrowRightIcon, PlusIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";

export default function ButtonWithIcon() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button>
        <PlusIcon /> Add invoice
      </Button>
      <Button variant="secondary">
        Next step <ArrowRightIcon />
      </Button>
    </div>
  );
}
