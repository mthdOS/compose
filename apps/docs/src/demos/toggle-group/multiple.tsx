import { BoldIcon, ItalicIcon, UnderlineIcon } from "@compose/symbols/unicode";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";

export default function ToggleGroupDemo() {
  return (
    <ToggleGroup aria-label="Text style" defaultValue={["bold"]} multiple>
      <ToggleGroupItem aria-label="Bold" value="bold">
        <BoldIcon />
      </ToggleGroupItem>
      <ToggleGroupItem aria-label="Italic" value="italic">
        <ItalicIcon />
      </ToggleGroupItem>
      <ToggleGroupItem aria-label="Underline" value="underline">
        <UnderlineIcon />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
