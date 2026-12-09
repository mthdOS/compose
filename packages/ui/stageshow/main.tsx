import { Switch } from "@compose/ui/components/switch";
import { ToastProvider } from "@compose/ui/components/toast";
import { Agentation } from "agentation";
import { Fragment, StrictMode, useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { SPECIMENS } from "./specimens";
import "./styles.css";

/** The first dozen cards stagger by 25ms; the rest share the last step. */
const STAGGER_CAP = 11;

function stagger(index: number): CSSProperties {
  return { "--i": Math.min(index, STAGGER_CAP) } as CSSProperties;
}

/** Tile footprints on the grid: wide is two columns, tall two rows, big both. The rest are one cell. */
const SIZES: Record<string, string> = {
  Accordion: "tile-tall",
  Alert: "tile-wide",
  "Alert dialog": "tile-wide",
  Button: "tile-wide",
  Calendar: "tile-big",
  Card: "tile-big",
  "Checkbox group": "tile-tall",
  Form: "tile-wide",
  Item: "tile-wide",
  Pagination: "tile-wide",
  Progress: "tile-wide",
  "Radio group": "tile-tall",
  "Scroll area": "tile-tall",
  Slider: "tile-wide",
  Table: "tile-wide",
  Tabs: "tile-wide",
  Textarea: "tile-tall",
  Toast: "tile-wide",
  Toolbar: "tile-wide",
  "Toggle group": "tile-wide",
};

/** The Compose tile sits in the middle of the grid, so the primitives surround it. */
const MIDDLE = Math.floor(SPECIMENS.length / 2);

/** Counts the grid's live columns so the hero can sit in the true middle at any width. */
function useColumns(ref: React.RefObject<HTMLElement | null>): number {
  const [columns, setColumns] = useState(3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const count = () =>
      setColumns(getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length);
    count();
    const observer = new ResizeObserver(count);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return columns;
}

function Stageshow() {
  const [dark, setDark] = useState(true);
  const page = useRef<HTMLElement>(null);
  const columns = useColumns(page);
  /* Two columns wide on an even grid and one on an odd grid, so it always has the same space either side. */
  const span = columns >= 4 && columns % 2 === 0 ? 2 : 1;
  const start = Math.floor((columns - span) / 2) + 1;

  function toggleTheme(checked: boolean) {
    setDark(checked);
    document.documentElement.classList.toggle("dark", checked);
  }

  const HERO = (
    <header
      className="tile tile-hero"
      style={{ ...stagger(MIDDLE), gridColumn: `${start} / span ${span}` }}
    >
      <h1>Compose</h1>
      <p>Every primitive in one place, from everyday actions to overlays.</p>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={dark} onCheckedChange={toggleTheme} />
        Dark
      </label>
    </header>
  );

  return (
    <ToastProvider position="bottom-center">
      <main className="page" ref={page}>
        {SPECIMENS.map((specimen, index) => (
          <Fragment key={specimen.title}>
            {index === MIDDLE ? HERO : null}
            <section
              aria-label={specimen.title}
              className={`tile ${SIZES[specimen.title] ?? ""}`.trim()}
              style={stagger(index < MIDDLE ? index : index + 1)}
            >
              <div className="tile-body">{specimen.body}</div>
            </section>
          </Fragment>
        ))}
      </main>
      {import.meta.env.DEV && <Agentation endpoint="http://localhost:4747" />}
    </ToastProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Stageshow />
  </StrictMode>,
);
