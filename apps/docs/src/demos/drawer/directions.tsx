import { Button } from "@compose/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@compose/ui/components/drawer";

const DIRECTIONS = [
  { position: "top", label: "Top" },
  { position: "right", label: "Right" },
  { position: "bottom", label: "Bottom" },
  { position: "left", label: "Left" },
] as const;

export default function DrawerDirections() {
  return (
    <div className="flex flex-wrap gap-3">
      {DIRECTIONS.map(({ position, label }) => (
        <Drawer key={position} position={position}>
          <DrawerTrigger render={<Button variant="raised" />}>{label}</DrawerTrigger>
          <DrawerPopup showCloseButton>
            <DrawerHeader>
              <DrawerTitle>{label}</DrawerTitle>
              <DrawerDescription>Swipe back towards the edge to close it.</DrawerDescription>
            </DrawerHeader>
          </DrawerPopup>
        </Drawer>
      ))}
    </div>
  );
}
