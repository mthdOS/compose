import { Button } from "@compose/ui/components/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@compose/ui/components/collapsible";

export default function CollapsibleDemo() {
  return (
    <Collapsible className="flex w-full max-w-80 flex-col items-start">
      <CollapsibleTrigger render={<Button variant="raised" />}>Advanced options</CollapsibleTrigger>
      <CollapsiblePanel>
        <p className="pt-3 text-meta text-muted-foreground">
          Builds stop after 20 minutes unless you raise the limit.
        </p>
      </CollapsiblePanel>
    </Collapsible>
  );
}
