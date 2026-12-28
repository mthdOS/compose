import { Checkbox } from "@compose/ui/components/checkbox";
import { Label } from "@compose/ui/components/label";
import { useState } from "react";

export default function CheckboxIndeterminate() {
  const [some, setSome] = useState(true);

  return (
    <Label>
      <Checkbox indeterminate={some} onCheckedChange={() => setSome(false)} /> Select all invoices
    </Label>
  );
}
