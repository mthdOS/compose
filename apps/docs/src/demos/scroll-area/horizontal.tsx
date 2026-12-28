import { ScrollArea } from "@compose/ui/components/scroll-area";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August"];

export default function ScrollAreaHorizontal() {
  return (
    <ScrollArea className="w-full max-w-80 border" scrollFade>
      <ul className="flex w-max gap-6 p-4 text-sm">
        {MONTHS.map((month) => (
          <li key={month}>{month}</li>
        ))}
      </ul>
    </ScrollArea>
  );
}
