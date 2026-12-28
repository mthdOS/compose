import { Input } from "@compose/ui/components/input";
import { Slider } from "@compose/ui/components/slider";
import { Switch } from "@compose/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { trackPointerFocus } from "@compose/ui/lib/focus";
import * as components from "@compose/symbols";
import { codepoints, type SymbolName } from "@compose/symbols/codepoints";
import { Agentation } from "agentation";
import {
  StrictMode,
  useDeferredValue,
  useState,
  type ComponentType,
  type CSSProperties,
  type SVGProps,
} from "react";
import { createRoot } from "react-dom/client";
import table from "../../symbols/icons-data/_needs.json";
import "./symbols.css";

type Draw = "component" | "font";
type Product = keyof typeof table.products;

const NAMES = Object.keys(codepoints) as SymbolName[];
const LINES = NAMES.filter((name) => !name.endsWith("-filled"));
const PRODUCTS = Object.keys(table.products) as Product[];
const CATEGORIES = [...new Set(table.needs.map((need) => need.category))];
const SIZES = ["16", "18", "24", "48"];

/** A sentence per family, with icons among the words at the text's own weight. */
const SENTENCES: { family: string; words: (string | { icon: SymbolName })[] }[] = [
  {
    family: "Sans",
    words: [
      { icon: "magnifying-glass" },
      " Find a page, ",
      { icon: "bookmark" },
      " keep it, ",
      { icon: "share-os" },
      " share it",
    ],
  },
  {
    family: "Serif",
    words: [
      { icon: "book-open" },
      " Read a chapter, ",
      { icon: "pencil" },
      " note the margin, ",
      { icon: "heart-filled" },
      " remember it",
    ],
  },
  {
    family: "Mono",
    words: [
      { icon: "branch" },
      " main ",
      { icon: "check-circle-2" },
      " 214 passed ",
      { icon: "circle-x" },
      " 0 failed",
    ],
  },
];

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** Every icon by its own name, so a name without a component stops the page. */
const ICONS = Object.fromEntries(
  NAMES.map((name) => {
    const pascal = name.replace(/(^|-)(\w)/g, (_, __, letter: string) => letter.toUpperCase());
    const icon = (components as Record<string, unknown>)[`${pascal}Icon`];
    if (!icon) throw new Error(`@compose/symbols has no component for "${name}"`);
    return [name, icon as Icon];
  }),
) as Record<SymbolName, Icon>;

function Glyph({ name, draw }: { name: SymbolName; draw: Draw }) {
  if (draw === "font") {
    return (
      <span aria-hidden="true" className="glyph">
        {String.fromCodePoint(codepoints[name])}
      </span>
    );
  }
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" className="icon" />;
}

function Cell({ name, draw }: { name: SymbolName; draw: Draw }) {
  const filled = `${name}-filled` as SymbolName;
  return (
    <li className="cell" id={name}>
      <span className="pair">
        <span className="slot">
          <Glyph draw={draw} name={name} />
        </span>
        {filled in codepoints && (
          <span className="slot" id={filled}>
            <Glyph draw={draw} name={filled} />
          </span>
        )}
      </span>
      <span className="name">{name}</span>
      <span className="code">U+{codepoints[name].toString(16).toUpperCase()}</span>
    </li>
  );
}

function Symbols() {
  const [query, setQuery] = useState("");
  const [draw, setDraw] = useState<Draw>("component");
  const [size, setSize] = useState("24");
  const [stroke, setStroke] = useState(2);
  const [weight, setWeight] = useState(400);
  const [grid, setGrid] = useState(false);
  const [dark, setDark] = useState(false);
  const wanted = useDeferredValue(query.trim().toLowerCase());

  const matches = (text: string) => text.toLowerCase().includes(wanted);
  const needs = table.needs
    .map((need) => ({
      ...need,
      icons: (matches(need.need) || matches(need.category)
        ? need.icons
        : need.icons.filter(matches)) as SymbolName[],
    }))
    .filter((need) => need.icons.length > 0);

  const settings = {
    "--size": `${size}px`,
    "--stroke": stroke,
    "--weight": weight,
  } as CSSProperties;

  return (
    <main className="sheet" data-grid={grid || undefined} style={settings}>
      <header className="head">
        <h1>Compose symbols</h1>
        <p>
          {LINES.length} line icons and {NAMES.length - LINES.length} filled, grouped by the need
          each one answers
        </p>
      </header>

      <div aria-label="View" className="bar" role="group">
        <Input
          aria-label="Search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or need"
          type="search"
          value={query}
        />
        <ToggleGroup
          aria-label="Drawn by"
          onValueChange={(value) => setDraw((value[0] as Draw | undefined) ?? draw)}
          value={[draw]}
        >
          <ToggleGroupItem value="component">Component</ToggleGroupItem>
          <ToggleGroupItem value="font">Font</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          aria-label="Size in pixels"
          onValueChange={(value) => setSize(value[0] ?? size)}
          value={[size]}
        >
          {SIZES.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {option}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {draw === "component" ? (
          <Slider label="Stroke" max={3} min={1} onChange={setStroke} step={0.25} value={stroke} />
        ) : (
          <Slider
            label="Weight"
            max={950}
            min={100}
            onChange={setWeight}
            step={50}
            value={weight}
          />
        )}
        <label className="switch">
          <Switch checked={grid} onCheckedChange={setGrid} />
          Grid
        </label>
        <label className="switch">
          <Switch
            checked={dark}
            onCheckedChange={(checked) => {
              setDark(checked);
              document.documentElement.classList.toggle("dark", checked);
            }}
          />
          Dark
        </label>
      </div>

      {!wanted && (
        <section className="category">
          <h2>In text</h2>
          {SENTENCES.map(({ family, words }) => (
            <p className="sentence" data-family={family} key={family}>
              {words.map((word, index) =>
                typeof word === "string" ? (
                  word
                ) : (
                  <span aria-hidden="true" key={index}>
                    {String.fromCodePoint(codepoints[word.icon])}
                  </span>
                ),
              )}
            </p>
          ))}
        </section>
      )}

      {CATEGORIES.map((category) => {
        const rows = needs.filter((need) => need.category === category);
        if (rows.length === 0) return null;
        return (
          <section className="category" key={category}>
            <h2>
              {category} <span>{rows.reduce((sum, need) => sum + need.icons.length, 0)}</span>
            </h2>
            {rows.map((need) => (
              <div className="need" key={need.need}>
                <div>
                  <h3>{need.need}</h3>
                  <p>
                    {need.products.length === PRODUCTS.length
                      ? "Every product"
                      : need.products
                          .map((product) => table.products[product as Product])
                          .join(", ")}
                  </p>
                </div>
                <ul className="cells">
                  {need.icons.map((name) => (
                    <Cell draw={draw} key={name} name={name} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}

      {needs.length === 0 && <p className="none">No icon matches “{query}”.</p>}
      {import.meta.env.DEV && <Agentation endpoint="http://localhost:4747" />}
    </main>
  );
}

trackPointerFocus();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Symbols />
  </StrictMode>,
);
