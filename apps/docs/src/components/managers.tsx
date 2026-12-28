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

/** Shows one of the code blocks it is given, each under the name of its package manager, and remembers the choice. */
export function Managers(blocks: Record<string, ReactNode>) {
  const manager = useSyncExternalStore(subscribe, read, () => FIRST);

  return (
    <Tabs className="gap-3" onValueChange={choose} value={manager}>
      <TabsList aria-label="Package manager" size="sm" variant="segmented">
        {MANAGERS.map(({ name, logo }) => (
          <TabsTab key={name} value={name}>
            {logo}
            {name}
          </TabsTab>
        ))}
      </TabsList>
      {MANAGERS.map(({ name }) => (
        <TabsPanel keepMounted key={name} value={name}>
          {blocks[name]}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
