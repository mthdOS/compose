import { Dnd, DndHandle, DndItem, type DndLayout, type DndPack } from "@compose/ui/components/dnd";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { useState } from "react";

const PACKS: DndPack[] = ["vertical", "horizontal", "none"];

const LAYOUT: DndLayout = [
  { id: "a", x: 0, y: 0, w: 2, h: 1 },
  { id: "b", x: 3, y: 1, w: 1, h: 1 },
  { id: "c", x: 1, y: 2, w: 1, h: 1 },
  { id: "d", x: 2, y: 3, w: 2, h: 1 },
];

export default function DndPackingDemo() {
  const [pack, setPack] = useState<DndPack>("vertical");

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <ToggleGroup
        aria-label="Packing"
        onValueChange={(value) => setPack((value[0] as DndPack | undefined) ?? pack)}
        value={[pack]}
      >
        {PACKS.map((option) => (
          <ToggleGroupItem className="capitalize" key={option} value={option}>
            {option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Dnd
        aria-label="Letters"
        columns={4}
        defaultLayout={LAYOUT}
        pack={pack}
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
