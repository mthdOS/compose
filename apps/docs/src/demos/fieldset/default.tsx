import { Field, FieldLabel } from "@compose/ui/components/field";
import { Fieldset, FieldsetLegend } from "@compose/ui/components/fieldset";
import { Input } from "@compose/ui/components/input";

export default function FieldsetDemo() {
  return (
    <Fieldset className="w-full max-w-80">
      <FieldsetLegend>Shipping address</FieldsetLegend>
      <Field name="street">
        <FieldLabel>Street</FieldLabel>
        <Input autoComplete="street-address" />
      </Field>
      <Field name="city">
        <FieldLabel>City</FieldLabel>
        <Input autoComplete="address-level2" />
      </Field>
      <Field name="postcode">
        <FieldLabel>Postcode</FieldLabel>
        <Input autoComplete="postal-code" />
      </Field>
    </Fieldset>
  );
}
