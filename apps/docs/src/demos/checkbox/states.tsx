import { Checkbox } from "@compose/ui/components/checkbox";
import { Label } from "@compose/ui/components/label";

export default function CheckboxStates() {
  return (
    <div className="flex flex-wrap gap-6">
      <Label>
        <Checkbox /> Off
      </Label>
      <Label>
        <Checkbox defaultChecked /> On
      </Label>
      <Label>
        <Checkbox disabled /> Disabled
      </Label>
      <Label>
        <Checkbox defaultChecked disabled /> Disabled and on
      </Label>
    </div>
  );
}
