import { Button } from "@compose/ui/components/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@compose/ui/components/collapsible";

export default function CollapsibleOpen() {
  return (
    <Collapsible className="flex w-full max-w-80 flex-col items-start" defaultOpen>
      <CollapsibleTrigger render={<Button variant="raised" />}>Order details</CollapsibleTrigger>
      <CollapsiblePanel>
        <p className="pt-3 text-meta text-muted-foreground">Two items, sent on 12 January.</p>
      </CollapsiblePanel>
    </Collapsible>
  );
}
