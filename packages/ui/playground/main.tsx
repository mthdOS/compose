import { Switch } from "@compose/ui/components/switch";
import { ToastProvider } from "@compose/ui/components/toast";
import { Agentation } from "agentation";
import { StrictMode, useState, type CSSProperties } from "react";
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

function Playground() {
  const [dark, setDark] = useState(true);

  function toggleTheme(checked: boolean) {
    setDark(checked);
    document.documentElement.classList.toggle("dark", checked);
  }

  return (
    <ToastProvider position="bottom-center">
      <main className="page">
        <header className="tile tile-hero" style={stagger(0)}>
          <h1>Compose</h1>
          <p>Every primitive in one place, from everyday actions to overlays.</p>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={dark} onCheckedChange={toggleTheme} />
            Dark
          </label>
        </header>

        {SPECIMENS.map((specimen, index) => (
          <section
            aria-label={specimen.title}
            className={`tile ${SIZES[specimen.title] ?? ""}`.trim()}
            key={specimen.title}
            style={stagger(index + 1)}
          >
            <div className="tile-body">{specimen.body}</div>
          </section>
        ))}
      </main>
      {import.meta.env.DEV && <Agentation endpoint="http://localhost:4747" />}
    </ToastProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Playground />
  </StrictMode>,
);
