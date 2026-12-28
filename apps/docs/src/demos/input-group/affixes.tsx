import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@compose/ui/components/input-group";

export default function InputGroupAffixes() {
  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <InputGroup>
        <InputGroupInput aria-label="Website" placeholder="example.com" />
        <InputGroupAddon>
          <InputGroupText>https://</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupInput aria-label="Weight in kilograms" inputMode="decimal" placeholder="12.5" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>kg</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
