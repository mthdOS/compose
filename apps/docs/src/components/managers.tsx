import { CheckmarkIcon, CopyIcon } from "@compose/symbols/unicode";
import { buttonVariants } from "@compose/ui/components/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@compose/ui/components/tabs";
import { type ReactNode, useSyncExternalStore } from "react";
import { MANAGERS } from "@/lib/managers";

const KEY = "package-manager";
const FIRST = MANAGERS[0]!.name;

/** Kept outside the component, so every switch on the page shows the same choice. */
let chosen: string | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(): string {
  if (chosen) return chosen;
  // Using storage throws where the browser blocks it.
  try {
    const stored = localStorage.getItem(KEY);
    chosen = MANAGERS.find(({ name }) => name === stored)?.name;
  } catch {}
  return (chosen ??= FIRST);
}

function choose(name: string) {
  chosen = name;
  try {
    localStorage.setItem(KEY, name);
  } catch {}
  for (const listener of listeners) listener();
}

interface Props {
  /** The package that the commands add. */
  package: string;
  /** The command of each package manager, under its name. */
  [manager: string]: ReactNode;
}

/** Shows the command of one package manager under a row that switches between them, and remembers the choice. */
export function Managers({ package: name, ...commands }: Props) {
  const chosen = useSyncExternalStore(subscribe, read, () => FIRST);
  const add = MANAGERS.find((manager) => manager.name === chosen)!.add;

  return (
    <Tabs className="gap-0" onValueChange={choose} value={chosen}>
      <div className="flex items-center justify-between border-b ps-2.5 pe-1">
        <TabsList
          aria-label="Package manager"
          className="data-[orientation=horizontal]:py-1.5"
          size="sm"
          variant="underline"
        >
          {MANAGERS.map(({ name, logo }) => (
            // Four names and four logos don't fit beside the copy button on the narrowest phones.
            <TabsTab className="text-sm @max-[19.5rem]:[&_svg]:hidden" key={name} value={name}>
              {logo}
              {name}
            </TabsTab>
          ))}
        </TabsList>
        {/* The key gives each command a button of its own, so a new choice never shows as copied. */}
        <button
          aria-label="Copy code"
          className={buttonVariants({ variant: "ghost-muted", size: "icon-sm" })}
          data-copy={`${add} ${name}`}
          key={chosen}
          type="button"
        >
          <span className="swap">
            <CopyIcon />
            <CheckmarkIcon />
          </span>
        </button>
      </div>
      {MANAGERS.map(({ name }) => (
        <TabsPanel keepMounted key={name} value={name}>
          {commands[name]}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
