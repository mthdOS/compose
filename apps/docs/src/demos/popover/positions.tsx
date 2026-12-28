import { Button } from "@compose/ui/components/button";
import {
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@compose/ui/components/popover";

const POSITIONS = [
  { side: "top", label: "Top" },
  { side: "right", label: "Right" },
  { side: "bottom", label: "Bottom" },
  { side: "left", label: "Left" },
] as const;

export default function PopoverPositions() {
  return (
    <div className="flex flex-wrap gap-3">
      {POSITIONS.map(({ side, label }) => (
        <Popover key={side}>
          <PopoverTrigger render={<Button variant="raised" />}>{label}</PopoverTrigger>
          <PopoverPopup side={side}>
            <PopoverTitle>{label}</PopoverTitle>
          </PopoverPopup>
        </Popover>
      ))}
    </div>
  );
}
