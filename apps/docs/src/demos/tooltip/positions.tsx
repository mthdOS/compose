import { Button } from "@compose/ui/components/button";
import {
  Tooltip,
  TooltipPopup,
  TooltipProvider,
  TooltipTrigger,
} from "@compose/ui/components/tooltip";

const POSITIONS = [
  { side: "top", label: "Top" },
  { side: "right", label: "Right" },
  { side: "bottom", label: "Bottom" },
  { side: "left", label: "Left" },
] as const;

export default function TooltipPositions() {
  return (
    <TooltipProvider>
      <div className="flex flex-wrap gap-3">
        {POSITIONS.map(({ side, label }) => (
          <Tooltip key={side}>
            <TooltipTrigger render={<Button variant="raised" />}>{label}</TooltipTrigger>
            <TooltipPopup side={side}>Opens on this side</TooltipPopup>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}
