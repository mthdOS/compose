import { Label } from "@compose/ui/components/label";
import { NativeSelect } from "@compose/ui/components/native-select";

export default function NativeSelectDemo() {
  return (
    <div className="flex w-full max-w-64 flex-col gap-2">
      <Label htmlFor="billing-period">Billing period</Label>
      <NativeSelect className="w-full" defaultValue="monthly" id="billing-period">
        <option value="monthly">Monthly</option>
        <option value="yearly">Yearly</option>
      </NativeSelect>
    </div>
  );
}
