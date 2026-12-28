import { Button } from "@compose/ui/components/button";
import {
  Tooltip,
  TooltipPopup,
  TooltipProvider,
  TooltipTrigger,
} from "@compose/ui/components/tooltip";

const POSITIONS = [
  { side: "top", label: "Top", hint: "Above the button" },
  { side: "right", label: "Right", hint: "To the right" },
  { side: "bottom", label: "Bottom", hint: "Below the button" },
  { side: "left", label: "Left", hint: "To the left" },
] as const;

export default function TooltipPositions() {
  return (
    <TooltipProvider>
      <div className="flex flex-wrap gap-3">
        {POSITIONS.map(({ side, label, hint }) => (
          <Tooltip key={side}>
            <TooltipTrigger render={<Button variant="raised" />}>{label}</TooltipTrigger>
            <TooltipPopup side={side}>{hint}</TooltipPopup>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}
