import { Input } from "@compose/ui/components/input";

export default function InputStates() {
  return (
    <div className="flex w-full max-w-72 flex-col gap-3">
      <Input aria-label="Read only" defaultValue="Read only" readOnly />
      <Input aria-label="Disabled" defaultValue="Disabled" disabled />
      <Input aria-invalid aria-label="Invalid" defaultValue="Invalid" />
    </div>
  );
}
