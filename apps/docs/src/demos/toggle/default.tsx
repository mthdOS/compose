import { BookmarkIcon } from "@compose/symbols/unicode";
import { Toggle } from "@compose/ui/components/toggle";

export default function ToggleDemo() {
  return (
    <Toggle variant="outline">
      <BookmarkIcon /> Keep for later
    </Toggle>
  );
}
