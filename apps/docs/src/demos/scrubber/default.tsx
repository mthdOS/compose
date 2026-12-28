import { Scrubber } from "@compose/ui/components/scrubber";

const describe = (index: number): string => `Photo ${index + 1}`;

export default function ScrubberDemo() {
  return (
    <div className="w-full max-w-96 pt-8">
      <Scrubber
        aria-label="Photo timeline"
        count={48}
        defaultValue={20}
        getAriaValueText={describe}
        getLabel={describe}
      />
    </div>
  );
}
