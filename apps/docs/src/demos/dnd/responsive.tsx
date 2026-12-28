import {
  Dnd,
  DndHandle,
  DndItem,
  type DndLayout,
  fitLayout,
  useDndColumns,
} from "@compose/ui/components/dnd";
import { useRef, useState } from "react";

const WIDE: DndLayout = [
  { id: "inbox", x: 0, y: 0, w: 4, h: 2 },
  { id: "today", x: 4, y: 0, w: 2, h: 1 },
  { id: "later", x: 4, y: 1, w: 2, h: 1 },
];

export default function DndResponsiveDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const columns = useDndColumns(ref, { 0: 2, 480: 6 });
  const [layouts, setLayouts] = useState<Record<number, DndLayout>>({ 6: WIDE });

  return (
    <Dnd
      aria-label="Tasks"
      columns={columns}
      layout={layouts[columns] ?? fitLayout(layouts[6] ?? WIDE, columns)}
      onLayoutChange={(layout) => setLayouts({ ...layouts, [columns]: layout })}
      ref={ref}
    >
      {WIDE.map(({ id }) => (
        <DndItem
          className="flex items-start gap-1 px-1.5 py-2.5 text-sm capitalize leading-7 sm:py-3 sm:leading-6"
          id={id}
          key={id}
          label={id}
        >
          <DndHandle />
          {id}
        </DndItem>
      ))}
    </Dnd>
  );
}
