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

const WIDE = new Set(["Button", "Table", "Card", "Alert", "Toolbar", "Item", "Toast", "Form"]);

function Playground() {
  const [dark, setDark] = useState(true);
  const [ink, setInk] = useState(false);
  const [dusk, setDusk] = useState(false);

  function toggleTheme(checked: boolean) {
    setDark(checked);
    document.documentElement.classList.toggle("dark", checked);
  }

  function toggleInk(checked: boolean) {
    setInk(checked);
    if (checked) document.documentElement.dataset.surface = "ink";
    else delete document.documentElement.dataset.surface;
  }

  function toggleDusk(checked: boolean) {
    setDusk(checked);
    if (checked) document.documentElement.dataset.tone = "dusk";
    else delete document.documentElement.dataset.tone;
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
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={ink} onCheckedChange={toggleInk} />
            Ink
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={dusk} onCheckedChange={toggleDusk} />
            Dusk (ink tone)
          </label>
        </header>

        {SPECIMENS.map((specimen, index) => (
          <section
            aria-label={specimen.title}
            className={WIDE.has(specimen.title) ? "tile tile-wide" : "tile"}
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
