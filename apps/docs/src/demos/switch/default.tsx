import { Label } from "@compose/ui/components/label";
import { Switch } from "@compose/ui/components/switch";

export default function SwitchDemo() {
  return (
    <Label>
      <Switch defaultChecked /> Send read receipts
    </Label>
  );
}
