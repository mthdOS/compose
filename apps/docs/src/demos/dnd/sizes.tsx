import { Dnd, DndHandle, DndItem, type DndLayout } from "@compose/ui/components/dnd";

const SIZES = ["sm", "default", "lg"] as const;

const LAYOUT: DndLayout = [
  { id: "one", x: 0, y: 0, w: 1, h: 1 },
  { id: "two", x: 1, y: 0, w: 1, h: 1 },
];

export default function DndSizesDemo() {
  return (
    <div className="flex w-full flex-col gap-6">
      {SIZES.map((size) => (
        <Dnd aria-label={size} columns={2} defaultLayout={LAYOUT} key={size} size={size}>
          <DndItem
            className="flex items-start gap-1 px-1.5 py-2.5 text-sm leading-7 sm:py-3 sm:leading-6"
            id="one"
            label={`${size}, first`}
          >
            <DndHandle />
            {size}
          </DndItem>
          <DndItem className="px-1.5 py-2.5 sm:py-3" id="two" label={`${size}, second`}>
            <DndHandle />
          </DndItem>
        </Dnd>
      ))}
    </div>
  );
}
