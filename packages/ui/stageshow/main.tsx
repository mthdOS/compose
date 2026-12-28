import { Switch } from "@compose/ui/components/switch";
import { ToastProvider } from "@compose/ui/components/toast";
import { trackPointerFocus } from "@compose/ui/lib/focus";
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
import { planBento, type Kind, type Need } from "./layout";
import { SPECIMENS } from "./specimens";
import "./styles.css";

/** The first dozen cards stagger by 25ms; the rest share the last step. */
const STAGGER_CAP = 11;

function stagger(index: number): CSSProperties {
  return { "--i": Math.min(index, STAGGER_CAP) } as CSSProperties;
}

/** Swaps the palette in one frame: controls fade colour on hover, and would otherwise trail behind the page. */
function switchPalette(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  for (const animation of document.getAnimations()) {
    if (animation instanceof CSSTransition && animation.transitionProperty.endsWith("color")) {
      animation.finish();
    }
  }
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
          switchPalette(checked);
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

/**
 * How each primitive uses its box. Most keep their own size and sit centred (buttons, badges, switches,
 * a calendar). Fields, cards and the like keep their height and stretch across the box; a textarea and
 * a scroll area fill it, so they only ever grow as far as the box around them.
 */
const FLUID = new Set([
  "Accordion",
  "Autocomplete",
  "Card",
  "Combobox",
  "Dnd",
  "Input",
  "Native select",
  "Number field",
  "Progress",
  "Scrubber",
  "Select",
  "Slider",
  "Table",
  "Tabs",
]);
const FILL = new Set(["Scroll area", "Textarea"]);

const kindOf = (title: string): Kind =>
  FILL.has(title) ? "fill" : FLUID.has(title) ? "fluid" : "fixed";

/** Width a stretching primitive is measured at: a comfortable reading width for a field. */
const FLUID_WIDTH = 224;
/** The least a fill primitive needs, since it takes whatever box it is given. */
const FILL_MIN = { w: 120, h: 90 };

/** One seed per page load: the layout is random each visit, but steady while the window is resized. */
const SEED = Math.floor(Math.random() * 2 ** 31);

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
function Fit({ children, fill }: { children: ReactNode; fill: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = body.current;
    const box = inner.current;
    if (!frame || !box || fill) return;
    const fit = () => {
      box.style.setProperty("--z", "1");
      const scale = Math.min(
        1,
        frame.clientWidth / Math.max(1, box.scrollWidth),
        frame.clientHeight / Math.max(1, box.scrollHeight),
      );
      box.style.setProperty("--z", String(Math.max(0.5, scale)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [fill]);
  return (
    <div className="tile-body" ref={body}>
      <div className="tile-fit" ref={inner}>
        {children}
      </div>
    </div>
  );
}

/**
 * Measures every primitive once, off screen and unscaled, so each tile can be sized to what it holds.
 * It waits for the fonts, since text width decides the box.
 */
function Probe({ onMeasure }: { onMeasure: (needs: Need[]) => void }) {
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      if (!live) return;
      onMeasure(
        ITEMS.map((item, index) => {
          const box = boxes.current[index]!;
          const kind = kindOf(item.title);
          if (kind === "fill") return { kind, ...FILL_MIN };
          return { kind, w: Math.ceil(box.scrollWidth), h: Math.ceil(box.scrollHeight) };
        }),
      );
    };
    void (document.fonts?.ready ?? Promise.resolve()).then(measure);
    return () => {
      live = false;
    };
  }, [onMeasure]);
  return (
    <div aria-hidden="true" className="probe" inert>
      {ITEMS.map((item, index) => (
        <div
          className="tile-fit"
          key={item.title}
          ref={(node) => {
            boxes.current[index] = node;
          }}
          style={{
            inlineSize: kindOf(item.title) === "fixed" ? "max-content" : `${FLUID_WIDTH}px`,
          }}
        >
          {item.body}
        </div>
      ))}
    </div>
  );
}

function Stageshow() {
  const { width, height } = useViewport();
  const [needs, setNeeds] = useState<Need[] | null>(null);
  const plan = useMemo(
    () => (needs ? planBento(width, height, needs, SEED) : null),
    [width, height, needs],
  );
  if (!plan) return <Probe onMeasure={setNeeds} />;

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
            data-kind={kindOf(specimen.title)}
            key={specimen.title}
            style={{
              ...stagger(index < MIDDLE ? index : index + 1),
              ...place(plan.tiles[index]!),
            }}
          >
            <Fit fill={kindOf(specimen.title) === "fill"}>{specimen.body}</Fit>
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

trackPointerFocus();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Stageshow />
  </StrictMode>,
);
