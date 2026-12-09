import { Button } from "@compose/ui/components/button";
import { Switch } from "@compose/ui/components/switch";
import { Agentation } from "agentation";
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Inbox } from "./scenes/inbox";
import { Reader } from "./scenes/reader";
import { Settings } from "./scenes/settings";
import "./kit/stageshow.css";
import "./styles.css";

const FLAVOURS = ["base", "pages", "studio"] as const;

function Scene({
  caption,
  children,
  wide,
}: {
  caption: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <figure className={wide ? "scene scene-wide" : "scene"}>
      <div className="scene-stage">{children}</div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function Stageshow() {
  const [dark, setDark] = useState(true);
  const [flavour, setFlavour] = useState<(typeof FLAVOURS)[number]>("pages");

  function toggleTheme(checked: boolean) {
    setDark(checked);
    document.documentElement.classList.toggle("dark", checked);
  }

  /** The base system is neutral; a flavour is opted into per element with `data-flavour`. */
  function pickFlavour(next: (typeof FLAVOURS)[number]) {
    setFlavour(next);
    if (next === "base") document.documentElement.removeAttribute("data-flavour");
    else document.documentElement.setAttribute("data-flavour", next);
  }

  return (
    <main className="show">
      <header className="show-head">
        <div>
          <h1>Compose</h1>
          <p>The primitives in context: real components, staged.</p>
        </div>
        <div className="show-controls">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={dark} onCheckedChange={toggleTheme} />
            Dark
          </label>
          <div aria-label="Flavour" className="flex gap-1" role="group">
            {FLAVOURS.map((name) => (
              <Button
                aria-pressed={flavour === name}
                key={name}
                onClick={() => pickFlavour(name)}
                size="sm"
                variant={flavour === name ? "default" : "raised"}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
      </header>
      <div className="show-grid">
        <Scene caption="Reader: Tabs, Item rows, Avatar and Badge in a sidebar window" wide>
          <Reader dark={dark} />
        </Scene>
        <Scene caption="Inbox on a phone: the same rows at touch size">
          <Inbox dark={dark} />
        </Scene>
        <Scene caption="Preferences: Switch, Checkbox, Select and Button, driven by a script">
          <Settings dark={dark} />
        </Scene>
      </div>
      <Agentation />
    </main>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Stageshow />
    </StrictMode>,
  );
}
