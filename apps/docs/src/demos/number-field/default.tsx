import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@compose/ui/components/number-field";

export default function NumberFieldDemo() {
  return (
    <NumberField className="max-w-40" defaultValue={2} max={10} min={1}>
      <NumberFieldGroup>
        <NumberFieldDecrement />
        <NumberFieldInput aria-label="Seats" />
        <NumberFieldIncrement />
      </NumberFieldGroup>
    </NumberField>
  );
}
