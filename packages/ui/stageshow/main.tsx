import { Switch } from "@compose/ui/components/switch";
import { ToastProvider } from "@compose/ui/components/toast";
import { Agentation } from "agentation";
import {
  StrictMode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { planBento, type Span, type Upgrade } from "./layout";
import { SPECIMENS } from "./specimens";
import "./styles.css";

/** The first dozen cards stagger by 25ms; the rest share the last step. */
const STAGGER_CAP = 11;

function stagger(index: number): CSSProperties {
  return { "--i": Math.min(index, STAGGER_CAP) } as CSSProperties;
}

/** Theme is a primitive like the rest: a switch in a tile of its own, placed with the others. */
function ThemeSwitch() {
  const [dark, setDark] = useState(true);
  return (
    <label className="flex items-center justify-center gap-2 text-sm">
      <Switch
        checked={dark}
        onCheckedChange={(checked) => {
          setDark(checked);
          document.documentElement.classList.toggle("dark", checked);
        }}
      />
      Dark
    </label>
  );
}

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Every load deals the tiles in a new random order, so the bento is different each time. */
const ITEMS = shuffled([
  ...SPECIMENS,
  { group: "Actions and inputs", title: "Theme", body: <ThemeSwitch /> },
]);

/** What each primitive needs at minimum: most fit one cell, a few need height to show their content. */
const TALL = new Set(["Calendar", "Scroll area"]);
const BASE: Span[] = ITEMS.map((s) => ({ w: 1, h: TALL.has(s.title) ? 2 : 1 }));

/**
 * Spare cells go to primitives that fill the room they are given (a table, a slider, a card), never to a
 * lone button or trigger, which would sit lost in an empty tile. Which of them grow, and in what order,
 * is random too.
 */
const UPGRADES: Upgrade[] = shuffled<[string, Span]>([
  ["Table", { w: 2, h: 1 }],
  ["Slider", { w: 2, h: 1 }],
  ["Card", { w: 2, h: 1 }],
  ["Progress", { w: 2, h: 1 }],
  ["Accordion", { w: 1, h: 2 }],
  ["Textarea", { w: 1, h: 2 }],
]).flatMap(([title, to]) => {
  const index = ITEMS.findIndex((s) => s.title === title);
  return index < 0 ? [] : [{ index, to }];
});

/** The Compose tile's stagger step: the entrance ripples out from the middle of the page. */
const MIDDLE = Math.floor(ITEMS.length / 2);

function useViewport(): { width: number; height: number } {
  const [size, setSize] = useState(() => ({ width: innerWidth, height: innerHeight }));
  useLayoutEffect(() => {
    const update = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", update);
    return () => removeEventListener("resize", update);
  }, []);
  return size;
}

/**
 * Shrinks a primitive that is taller or wider than its tile, so nothing is cut off. Scaling is a
 * transform on an inner box sized to the tile divided by the scale, so fill-width controls still fill it.
 */
function Fit({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = body.current;
    const box = inner.current;
    if (!frame || !box) return;
    const fit = () => {
      box.style.setProperty("--z", "1");
      const scale = Math.min(
        1,
        frame.clientWidth / Math.max(1, box.scrollWidth),
        frame.clientHeight / Math.max(1, box.scrollHeight),
      );
      box.style.setProperty("--z", String(Math.max(0.55, scale)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="tile-body" ref={body}>
      <div className="tile-fit" ref={inner}>
        {children}
      </div>
    </div>
  );
}

function Stageshow() {
  const { width, height } = useViewport();
  const plan = useMemo(() => planBento(width, height, BASE, UPGRADES), [width, height]);

  const place = (p: { col: number; row: number; w: number; h: number }): CSSProperties => ({
    gridColumn: `${p.col} / span ${p.w}`,
    gridRow: `${p.row} / span ${p.h}`,
  });

  const pageStyle = {
    "--tile-gap": `${plan.gap}px`,
    "--tile-pad": `${plan.pad}px`,
    gridTemplateColumns: `repeat(${plan.cols}, minmax(0, 1fr))`,
    gridTemplateRows: plan.fits
      ? `repeat(${plan.rows}, minmax(0, 1fr))`
      : `repeat(${plan.rows}, minmax(7.5rem, auto))`,
  } as CSSProperties;

  return (
    <ToastProvider position="bottom-center">
      <main className="page" data-fit={plan.fits} style={pageStyle}>
        {ITEMS.map((specimen, index) => (
          <section
            aria-label={specimen.title}
            className="tile"
            key={specimen.title}
            style={{
              ...stagger(index < MIDDLE ? index : index + 1),
              ...place(plan.tiles[index]!),
            }}
          >
            <Fit>{specimen.body}</Fit>
          </section>
        ))}
        <header className="tile tile-hero" style={{ ...stagger(MIDDLE), ...place(plan.hero) }}>
          <h1>Compose</h1>
          <p>The Design System of Method Computer</p>
        </header>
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
