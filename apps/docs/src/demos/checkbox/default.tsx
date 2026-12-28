import { Checkbox } from "@compose/ui/components/checkbox";
import { Label } from "@compose/ui/components/label";

export default function CheckboxDemo() {
  return (
    <Label>
      <Checkbox defaultChecked /> Email me a receipt
    </Label>
  );
}
