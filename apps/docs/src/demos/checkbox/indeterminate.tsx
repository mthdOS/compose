import { Checkbox } from "@compose/ui/components/checkbox";
import { Label } from "@compose/ui/components/label";

export default function CheckboxIndeterminate() {
  return (
    <Label>
      <Checkbox indeterminate /> Select all invoices
    </Label>
  );
}
