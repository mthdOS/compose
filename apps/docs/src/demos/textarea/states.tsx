import { Textarea } from "@compose/ui/components/textarea";

export default function TextareaStates() {
  return (
    <div className="flex max-h-full w-full max-w-80 flex-col gap-3">
      <Textarea aria-label="Disabled" defaultValue="Disabled" disabled />
      <Textarea aria-invalid aria-label="Invalid" defaultValue="Invalid" />
    </div>
  );
}
