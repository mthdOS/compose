import { Slider } from "@compose/ui/components/slider";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { StrictMode, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import "./fonts.css";

const READING = [
  "A page is a small agreement between the person who set the type and the person who reads it. The reader agrees to stay a while; the type agrees to get out of the way. Most of the work is in the letters nobody notices: the spacing that keeps a line even, the curves that stay open when the text is small, the italic that leans without shouting.",
  "A long text asks a lot of its typeface. Over a few thousand words, a shape that is almost right becomes tiring, and one that is clearly right disappears. That is the test these fonts are built to pass: set a chapter, read it to the end, and remember the story instead of the face.",
];

const PAIRS = ["Il1", "O0", "cesag"];

const CODE = `function pick(items, wanted) {
  const found = items.find((item) => item.id === wanted);
  return found ?? items[0]; // 1 or l? O or 0?
}`;

type Style = "normal" | "italic";

function Fonts() {
  const [weight, setWeight] = useState(400);
  const [style, setStyle] = useState<Style>("normal");
  const specimen = { "--wght": weight, "--style": style } as CSSProperties;

  return (
    <main className="sheet">
      <section className="section">
        <h2 className="label">Serif</h2>
        {READING.map((text) => (
          <p className="prose prose-serif" key={text}>
            {text}
          </p>
        ))}
      </section>

      <section className="section">
        <h2 className="label">Sans</h2>
        {READING.map((text) => (
          <p className="prose prose-sans" key={text}>
            {text}
          </p>
        ))}
      </section>

      <section className="section" style={specimen}>
        <div className="controls">
          <Slider
            label="Weight"
            max={950}
            min={100}
            onChange={setWeight}
            step={10}
            value={weight}
          />
          <ToggleGroup
            aria-label="Style"
            onValueChange={(value) => setStyle((value[0] as Style | undefined) ?? style)}
            value={[style]}
          >
            <ToggleGroupItem value="normal">Regular</ToggleGroupItem>
            <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <p className="display display-serif">
          <span className="family">Serif</span>
          Quiet reading, all night
        </p>
        <p className="display display-sans">
          <span className="family">Sans</span>
          Quiet reading, all night
        </p>
      </section>

      <section className="section">
        <h2 className="label">Tells letters apart</h2>
        <ul className="pairs">
          {PAIRS.map((pair) => (
            <li key={pair}>
              {[...pair].map((glyph, index) => (
                <span key={`${glyph}${index}`}>{glyph}</span>
              ))}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <h2 className="label">Mono</h2>
        <pre className="code">
          <code>{CODE}</code>
        </pre>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Fonts />
  </StrictMode>,
);
