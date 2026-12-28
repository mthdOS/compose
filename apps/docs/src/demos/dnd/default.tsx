import { Dnd, DndHandle, DndItem, type DndLayout } from "@compose/ui/components/dnd";

const LAYOUT: DndLayout = [
  { id: "revenue", x: 0, y: 0, w: 2, h: 2, minW: 2 },
  { id: "orders", x: 2, y: 0, w: 2, h: 1, minW: 2 },
  { id: "refunds", x: 2, y: 1, w: 2, h: 1, minW: 2 },
  { id: "visitors", x: 0, y: 2, w: 2, h: 1, minW: 2 },
  { id: "signups", x: 2, y: 2, w: 2, h: 1, minW: 2 },
];

const CARDS = [
  { id: "revenue", label: "Revenue", value: "£48,200" },
  { id: "orders", label: "Orders", value: "312" },
  { id: "refunds", label: "Refunds", value: "4" },
  { id: "visitors", label: "Visitors", value: "9,480" },
  { id: "signups", label: "Sign-ups", value: "127" },
];

export default function DndDemo() {
  return (
    <Dnd aria-label="Shop figures" columns={4} defaultLayout={LAYOUT}>
      {CARDS.map(({ id, label, value }) => (
        <DndItem className="p-1.5" id={id} key={id} label={label}>
          <div className="flex items-center gap-1">
            <DndHandle />
            <h3 className="truncate text-muted-foreground text-sm">{label}</h3>
          </div>
          <p className="ps-2 font-medium text-lg tabular-nums">{value}</p>
        </DndItem>
      ))}
    </Dnd>
  );
}
