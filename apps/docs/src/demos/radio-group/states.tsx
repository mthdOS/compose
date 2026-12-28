import { Label } from "@compose/ui/components/label";
import { Radio, RadioGroup } from "@compose/ui/components/radio-group";

export default function RadioGroupStates() {
  return (
    <RadioGroup aria-label="Plan" defaultValue="team">
      <Label>
        <Radio value="free" /> Free
      </Label>
      <Label>
        <Radio value="team" /> Team
      </Label>
      <Label>
        <Radio disabled value="enterprise" /> Enterprise
      </Label>
    </RadioGroup>
  );
}
