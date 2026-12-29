import { Textarea } from "@compose/ui/components/textarea";

export default function TextareaSizes() {
  return (
    <div className="flex max-h-full w-full max-w-80 flex-col gap-3">
      <Textarea aria-label="Small" placeholder="Small" size="sm" />
      <Textarea aria-label="Default" placeholder="Default" />
      <Textarea aria-label="Large" placeholder="Large" size="lg" />
    </div>
  );
}
