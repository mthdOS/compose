import { Button } from "@compose/ui/components/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@compose/ui/components/collapsible";

export default function CollapsibleDemo() {
  return (
    <Collapsible className="flex w-full max-w-80 flex-col items-start">
      <CollapsibleTrigger render={<Button variant="raised" />}>Build limits</CollapsibleTrigger>
      <CollapsiblePanel>
        <p className="pt-3 text-meta text-muted-foreground">
          Builds stop after 20 minutes, and their logs are kept for 30 days.
        </p>
      </CollapsiblePanel>
    </Collapsible>
  );
}
