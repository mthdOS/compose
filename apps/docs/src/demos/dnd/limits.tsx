import { Dnd, DndHandle, DndItem, type DndLayout } from "@compose/ui/components/dnd";

const LAYOUT: DndLayout = [
  { id: "wide", x: 0, y: 0, w: 2, h: 1, minW: 2, maxW: 3, maxH: 2 },
  { id: "square", x: 2, y: 0, w: 2, h: 2, ratio: 1 },
  { id: "pinned", x: 0, y: 2, w: 4, h: 1, fixed: true },
];

const ITEMS = [
  { id: "wide", label: "2 or 3 wide" },
  { id: "square", label: "Square" },
  { id: "pinned", label: "Fixed" },
];

export default function DndLimitsDemo() {
  return (
    <Dnd aria-label="Limits" columns={4} defaultLayout={LAYOUT}>
      {ITEMS.map(({ id, label }) => (
        <DndItem
          className="flex items-start gap-1 px-1.5 py-2.5 not-has-data-[slot=dnd-handle]:ps-3 text-sm leading-7 sm:py-3 sm:leading-6"
          id={id}
          key={id}
          label={label}
        >
          <DndHandle />
          {label}
        </DndItem>
      ))}
    </Dnd>
  );
}
