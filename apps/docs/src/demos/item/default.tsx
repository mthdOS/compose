import { FileTextIcon, TrashIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTarget,
  ItemTitle,
} from "@compose/ui/components/item";

export default function ItemDemo() {
  return (
    <Item className="w-full max-w-96">
      <ItemMedia>
        <FileTextIcon aria-hidden="true" />
      </ItemMedia>
      <ItemContent>
        <ItemTarget render={<button type="button" />}>
          <ItemTitle>Quarterly report</ItemTitle>
        </ItemTarget>
        <ItemDescription>Edited yesterday</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button aria-label="Delete Quarterly report" size="icon-sm" variant="ghost-muted">
          <TrashIcon />
        </Button>
      </ItemActions>
    </Item>
  );
}
