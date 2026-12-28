import { Button } from "@compose/ui/components/button";
import {
  Popover,
  PopoverDescription,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@compose/ui/components/popover";

export default function PopoverDemo() {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="raised" />}>View status</PopoverTrigger>
      <PopoverPopup>
        <PopoverTitle>All checks passed</PopoverTitle>
        <PopoverDescription>The last one finished 4 minutes ago.</PopoverDescription>
      </PopoverPopup>
    </Popover>
  );
}
