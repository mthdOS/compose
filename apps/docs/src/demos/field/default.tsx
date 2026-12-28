import { Field, FieldDescription, FieldError, FieldLabel } from "@compose/ui/components/field";
import { Input } from "@compose/ui/components/input";

export default function FieldDemo() {
  return (
    <Field className="w-full max-w-80" name="slug">
      <FieldLabel>Project address</FieldLabel>
      <Input pattern="[a-z0-9\-]+" placeholder="spring-launch" required />
      <FieldDescription>Use lowercase letters, numbers and hyphens.</FieldDescription>
      <FieldError match="valueMissing">Enter an address for the project.</FieldError>
      <FieldError match="patternMismatch">
        Use only lowercase letters, numbers and hyphens.
      </FieldError>
    </Field>
  );
}
