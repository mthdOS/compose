import { Button } from "@compose/ui/components/button";
import { Dnd, DndItem, type DndLayout } from "@compose/ui/components/dnd";
import { useState } from "react";

const LAYOUT: DndLayout = [
  { id: "brief", x: 0, y: 0, w: 2, h: 1 },
  { id: "draft", x: 2, y: 0, w: 2, h: 1 },
  { id: "review", x: 0, y: 1, w: 4, h: 1 },
];

const NOTES = [
  { id: "brief", label: "Brief" },
  { id: "draft", label: "Draft" },
  { id: "review", label: "Review" },
];

export default function DndSurfaceDemo() {
  const [done, setDone] = useState<readonly string[]>([]);
  const toggle = (id: string) =>
    setDone((list) => (list.includes(id) ? list.filter((other) => other !== id) : [...list, id]));

  return (
    <Dnd aria-label="Notes" columns={4} defaultLayout={LAYOUT} drag="surface" resize="none">
      {NOTES.map(({ id, label }) => (
        <DndItem
          className="flex items-center justify-between gap-2 px-3"
          id={id}
          key={id}
          label={label}
        >
          <span className="truncate text-sm">{label}</span>
          <Button onClick={() => toggle(id)} size="sm" variant="ghost">
            {done.includes(id) ? "Reopen" : "Finish"}
          </Button>
        </DndItem>
      ))}
    </Dnd>
  );
}
