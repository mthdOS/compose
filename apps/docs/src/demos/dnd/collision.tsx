import {
  Dnd,
  type DndCollision,
  DndHandle,
  DndItem,
  type DndLayout,
} from "@compose/ui/components/dnd";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { useState } from "react";

const COLLISIONS: DndCollision[] = ["push", "block", "overlap"];

const LAYOUT: DndLayout = [
  { id: "a", x: 0, y: 0, w: 2, h: 2 },
  { id: "b", x: 2, y: 0, w: 2, h: 1 },
  { id: "c", x: 2, y: 1, w: 1, h: 1 },
];

export default function DndCollisionDemo() {
  const [collision, setCollision] = useState<DndCollision>("push");

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <ToggleGroup
        aria-label="Collision"
        onValueChange={(value) => setCollision((value[0] as DndCollision | undefined) ?? collision)}
        value={[collision]}
      >
        {COLLISIONS.map((option) => (
          <ToggleGroupItem className="capitalize" key={option} value={option}>
            {option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Dnd
        aria-label="Letters"
        collision={collision}
        columns={4}
        defaultLayout={LAYOUT}
        pack="none"
        resize="none"
        size="sm"
      >
        {LAYOUT.map(({ id }) => (
          <DndItem
            className="flex items-start gap-1 px-1.5 py-2.5 text-sm uppercase leading-7 sm:py-3 sm:leading-6"
            id={id}
            key={id}
            label={id.toUpperCase()}
          >
            <DndHandle />
            {id}
          </DndItem>
        ))}
      </Dnd>
    </div>
  );
}
