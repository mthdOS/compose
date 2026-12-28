import { ScrollArea } from "@compose/ui/components/scroll-area";

const CITIES = [
  "Amsterdam",
  "Berlin",
  "Copenhagen",
  "Dublin",
  "Edinburgh",
  "Florence",
  "Geneva",
  "Helsinki",
  "Istanbul",
  "Kraków",
];

export default function ScrollAreaDemo() {
  return (
    <ScrollArea className="h-44 w-full max-w-64 border" scrollFade>
      <ul className="flex flex-col gap-2 p-4 text-sm">
        {CITIES.map((city) => (
          <li key={city}>{city}</li>
        ))}
      </ul>
    </ScrollArea>
  );
}
