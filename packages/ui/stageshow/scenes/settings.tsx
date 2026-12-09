import { Badge } from "@compose/ui/components/badge";
import { Button } from "@compose/ui/components/button";
import { Checkbox } from "@compose/ui/components/checkbox";
import { Label } from "@compose/ui/components/label";
import { Select, SelectTrigger, SelectValue } from "@compose/ui/components/select";
import { Switch } from "@compose/ui/components/switch";
import { Stage, Window, type Act } from "../kit";
import { composeLook, type SceneProps } from "../look";

interface S {
  sync: boolean;
  images: boolean;
  quiet: boolean;
  saved: boolean;
}

const initial: S = { sync: false, images: true, quiet: false, saved: false };
const poster: S = { sync: true, images: true, quiet: true, saved: true };

const REST = { x: 560, y: 380 };

const REFRESH = [
  { label: "Every 15 minutes", value: "15" },
  { label: "Hourly", value: "60" },
] as const;

/** One pass through a preferences form: two toggles flip, then Save confirms on the button's own row. */
async function script(a: Act<S>) {
  await a.wait(700);
  await a.move("sync");
  await a.click();
  await a.set({ sync: true });
  await a.wait(500);
  await a.move("quiet");
  await a.click();
  await a.set({ quiet: true });
  await a.wait(600);
  await a.move("save");
  await a.click();
  await a.set({ saved: true });
  await a.wait(2200);
  // Reset with a visible cause: the confirmation clears, the switches settle back, the cursor returns.
  await a.set({ saved: false });
  await a.wait(300);
  await a.set({ sync: false, quiet: false });
  await a.move(REST);
  await a.wait(400);
}

/** A preferences window of real controls (Switch, Checkbox, Select, Button) driven by the scene state. */
export function Settings({ dark }: SceneProps) {
  return (
    <Stage
      cursor={{ at: REST, style: "arrow" }}
      height={340}
      initial={initial}
      poster={poster}
      script={script}
      theme={dark ? "dark" : "light"}
      tokens={composeLook}
      width={640}
    >
      {(s) => (
        <Window className="scene-window" title="Preferences">
          <div className="ss-host flex h-full flex-col gap-5 bg-card p-6">
            <div className="flex items-center justify-between gap-4" data-target="refresh">
              <Label htmlFor="refresh">Refresh feeds</Label>
              <Select defaultValue="15" items={[...REFRESH]}>
                <SelectTrigger aria-label="Refresh feeds" className="w-48" id="refresh">
                  <SelectValue />
                </SelectTrigger>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-4" data-target="sync">
              <Label>
                <span>
                  Sync over cellular
                  <span className="block font-normal text-muted-foreground text-sm">
                    Off by default, so reading never eats your plan.
                  </span>
                </span>
              </Label>
              <Switch aria-label="Sync over cellular" checked={s.sync} />
            </div>
            <div className="flex items-center justify-between gap-4" data-target="images">
              <Label>Load images</Label>
              <Checkbox aria-label="Load images" checked={s.images} />
            </div>
            <div className="flex items-center justify-between gap-4" data-target="quiet">
              <Label>Quiet hours</Label>
              <Switch aria-label="Quiet hours" checked={s.quiet} />
            </div>
            <div className="mt-auto flex items-center justify-end gap-3">
              {s.saved ? <Badge variant="success">Saved</Badge> : null}
              <span data-target="save">
                <Button>Save changes</Button>
              </span>
            </div>
          </div>
        </Window>
      )}
    </Stage>
  );
}
