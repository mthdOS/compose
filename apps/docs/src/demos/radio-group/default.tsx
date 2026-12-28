import { Label } from "@compose/ui/components/label";
import { Radio, RadioGroup } from "@compose/ui/components/radio-group";

export default function RadioGroupDemo() {
  return (
    <RadioGroup aria-label="Who can view" defaultValue="team">
      <Label>
        <Radio value="team" /> Your team
      </Label>
      <Label>
        <Radio value="link" /> Anyone with the link
      </Label>
      <Label>
        <Radio value="public" /> Everyone on the web
      </Label>
    </RadioGroup>
  );
}
