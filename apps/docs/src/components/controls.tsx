import { SearchIcon } from "@compose/symbols/unicode";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@compose/ui/components/input-group";
import { Slider } from "@compose/ui/components/slider";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { SymbolsChange } from "@/lib/field";
import { FORMATS, type Format } from "@/lib/formats";
import { type Index, search, wordsOf } from "@/lib/lookup";

interface Props {
  count: number;
  index: Index;
}

/** `U+F50E8`, `\F50E8` and `&#xF50E8;` as `F50E8`, and the character itself too. */
const readCode = (query: string) =>
  query
    .replace(/(?:u\+|\\|&#x)(?=f[56])/gi, "")
    .replace(/[\u{F5000}-\u{F6FFF}]/gu, (character) => character.codePointAt(0)!.toString(16));

/** Says how many symbols a search found, and what for if that isn't what someone typed. */
function describe(count: number, words: string[], typed: string): string {
  if (count === 0) return `No symbol for “${typed}”. Try another word.`;
  const read = words.join(" ");
  return read === wordsOf(typed).join(" ") ? `${count} found` : `${count} found for “${read}”`;
}

/** Searches the symbols around it, sets their size and weight, and chooses how their codepoints are written. */
export function Controls({ count, index }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [weight, setWeight] = useState(400);
  const [size, setSize] = useState(24);
  const [format, setFormat] = useState<Format>("Unicode");
  const wanted = useDeferredValue(readCode(query).trim());
  const found = useMemo(() => (wanted ? search(index, wanted) : undefined), [index, wanted]);

  // The field draws on a canvas, so it is told what to show.
  useEffect(() => {
    const root = ref.current?.closest("[data-symbols]");
    const detail: SymbolsChange = { items: found?.items, size, weight, format };
    root?.dispatchEvent(new CustomEvent("symbols:change", { detail }));
  }, [found, size, weight, format]);

  return (
    <div ref={ref} className="grid grid-cols-2 gap-3">
      <InputGroup className="col-span-2">
        <InputGroupInput
          aria-label="Search symbols"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${count} symbols`}
          type="search"
          value={query}
        />
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
      </InputGroup>
      <Slider
        className="max-sm:col-span-2"
        label="Weight"
        max={950}
        min={100}
        onChange={setWeight}
        step={50}
        value={weight}
      />
      <Slider
        className="max-sm:col-span-2"
        formatValue={(value) => `${value} px`}
        label="Size"
        max={64}
        min={12}
        onChange={setSize}
        value={size}
      />
      <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span aria-hidden="true" className="text-muted-foreground">
          Copy codes as
        </span>
        <ToggleGroup
          aria-label="Copy codes as"
          onValueChange={([next]) => next && setFormat(next as Format)}
          size="sm"
          value={[format]}
        >
          {Object.keys(FORMATS).map((name) => (
            <ToggleGroupItem key={name} value={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="ms-auto text-muted-foreground tabular-nums" role="status">
          {found && describe(found.items.length, found.words, wanted)}
        </p>
      </div>
    </div>
  );
}
