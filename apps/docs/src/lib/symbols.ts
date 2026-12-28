import { codepoints, type SymbolName } from "@compose/symbols/codepoints";
import CONCEPTS from "../../../../packages/symbols/icons-data/_concepts.json";
import NEEDS from "../../../../packages/symbols/icons-data/_needs.json";
import { mappings } from "../../../../packages/symbols/scripts/lucide/mapping";
import { build } from "./lookup";

export interface SymbolEntry {
  name: SymbolName;
  /** The character in the Compose Symbols font. */
  character: string;
  /** The codepoint in hexadecimal, such as `F509A`. */
  hex: string;
}

export interface SymbolSection {
  title: string;
  symbols: SymbolEntry[];
}

const entry = (name: SymbolName): SymbolEntry => ({
  name,
  character: String.fromCodePoint(codepoints[name]),
  hex: codepoints[name].toString(16).toUpperCase(),
});

/** Every symbol under the kind of work it is for. A filled one follows its line drawing. */
export const SECTIONS: SymbolSection[] = [
  ...new Set(NEEDS.needs.map(({ category }) => category)),
].map((title) => ({
  title,
  symbols: NEEDS.needs
    .filter(({ category }) => category === title)
    .flatMap(({ icons }) =>
      icons.flatMap((icon) =>
        [icon, `${icon}-filled`]
          .filter((name): name is SymbolName => name in codepoints)
          .map(entry),
      ),
    ),
}));

const ALL = SECTIONS.flatMap(({ symbols }) => symbols);
export const COUNT = ALL.length;

/** The symbol of each component: `archive` for `ArchiveIcon`. */
const byComponent = new Map(
  ALL.map(({ name }) => [
    `${name.replace(/(?:^|-)(\w)/g, (_, first) => first.toUpperCase())}Icon`,
    name,
  ]),
);

/** What else each line symbol is found by, and how much that says about it: a name most, what it is for least. */
const phrases = new Map<string, [string, number][]>();
const say = (name: string, phrase: string, weight: number) =>
  phrases.set(name, [...(phrases.get(name) ?? []), [phrase, weight]]);
for (const [concept, name] of Object.entries(CONCEPTS.concepts as Record<string, string>)) {
  say(name, concept, 3);
}
for (const { need, icons } of NEEDS.needs) for (const icon of icons) say(icon, need, 1);
for (const { hasMatch, lucideName, blodeName } of mappings) {
  const name = byComponent.get(blodeName);
  // `ArrowUpRight` is three words.
  if (hasMatch && name) say(name, lucideName.replace(/(?<=[a-z\d])(?=[A-Z])/g, " "), 2);
}
const records = import.meta.glob<{ icon: string; tags: string[] }>(
  "../../../../packages/symbols/icons-data/[a-z]*.json",
  { eager: true, import: "default" },
);
for (const { icon, tags } of Object.values(records)) for (const tag of tags) say(icon, tag, 1.5);

/** Finds a symbol by its place on the page, from its name, its codepoint, its Lucide name or what it is for. */
export const INDEX = build(
  ALL.map(({ name, hex }) => [
    [name, 3],
    [hex, 3],
    ...(phrases.get(name.replace(/-filled$/, "")) ?? []),
  ]),
);
