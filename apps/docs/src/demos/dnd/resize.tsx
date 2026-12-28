import {
  Dnd,
  DndHandle,
  DndItem,
  type DndLayout,
  type DndResize,
} from "@compose/ui/components/dnd";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { useState } from "react";

const RESIZE: DndResize[] = ["corner", "edges", "all", "none"];

const LAYOUT: DndLayout = [
  { id: "map", x: 1, y: 0, w: 3, h: 2 },
  { id: "list", x: 4, y: 0, w: 2, h: 2 },
];

const PANELS = [
  { id: "map", label: "Map" },
  { id: "list", label: "List" },
];

export default function DndResizeDemo() {
  const [resize, setResize] = useState<DndResize>("all");

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <ToggleGroup
        aria-label="Edges that resize"
        onValueChange={(value) => setResize((value[0] as DndResize | undefined) ?? resize)}
        value={[resize]}
      >
        {RESIZE.map((option) => (
          <ToggleGroupItem className="capitalize" key={option} value={option}>
            {option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Dnd aria-label="Panels" columns={6} defaultLayout={LAYOUT} pack="none" resize={resize}>
        {PANELS.map(({ id, label }) => (
          <DndItem
            className="flex items-start gap-1 px-1.5 py-2.5 text-sm leading-7 sm:py-3 sm:leading-6"
            id={id}
            key={id}
            label={label}
          >
            <DndHandle />
            {label}
          </DndItem>
        ))}
      </Dnd>
    </div>
  );
}
