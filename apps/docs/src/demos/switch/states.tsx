import { Label } from "@compose/ui/components/label";
import { Switch } from "@compose/ui/components/switch";

export default function SwitchStates() {
  return (
    <div className="flex flex-wrap gap-6">
      <Label>
        <Switch /> Off
      </Label>
      <Label>
        <Switch defaultChecked /> On
      </Label>
      <Label>
        <Switch disabled /> Disabled
      </Label>
      <Label>
        <Switch defaultChecked disabled /> Disabled and on
      </Label>
    </div>
  );
}
