import { Label } from "@compose/ui/components/label";
import { Textarea } from "@compose/ui/components/textarea";

export default function TextareaDemo() {
  return (
    <div className="flex max-h-full w-full max-w-80 flex-col gap-2">
      <Label htmlFor="release-notes">Release notes</Label>
      <Textarea id="release-notes" placeholder="Faster search, and a fix for expired links" />
    </div>
  );
}
