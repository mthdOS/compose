import { Button } from "@compose/ui/components/button";
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@compose/ui/components/drawer";
import { Label } from "@compose/ui/components/label";
import { Switch } from "@compose/ui/components/switch";

export default function DrawerDemo() {
  return (
    <Drawer position="bottom">
      <DrawerTrigger render={<Button variant="raised" />}>Filter invoices</DrawerTrigger>
      <DrawerPopup showBar>
        <DrawerHeader>
          <DrawerTitle>Filter invoices</DrawerTitle>
          <DrawerDescription>Filters apply to this list only.</DrawerDescription>
        </DrawerHeader>
        <DrawerPanel>
          <Label>
            <Switch /> Show overdue only
          </Label>
        </DrawerPanel>
        <DrawerFooter>
          <DrawerClose render={<Button />}>Apply filters</DrawerClose>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
