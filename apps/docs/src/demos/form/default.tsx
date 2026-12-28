import { Button } from "@compose/ui/components/button";
import { Field, FieldError, FieldLabel } from "@compose/ui/components/field";
import { Form } from "@compose/ui/components/form";
import { Input } from "@compose/ui/components/input";
import { useState } from "react";

export default function FormDemo() {
  const [invited, setInvited] = useState("");
  return (
    <Form
      className="w-full max-w-80"
      onSubmit={(event) => {
        event.preventDefault();
        setInvited(String(new FormData(event.currentTarget).get("email")));
      }}
    >
      <Field name="email">
        <FieldLabel>Email</FieldLabel>
        <Input placeholder="name@example.com" required type="email" />
        <FieldError match="valueMissing">Enter the person’s email address.</FieldError>
        <FieldError match="typeMismatch">Enter an address like name@example.com.</FieldError>
      </Field>
      <Button type="submit">Send invite</Button>
      <p className="text-meta text-muted-foreground" role="status">
        {invited && `Invite sent to ${invited}`}
      </p>
    </Form>
  );
}
