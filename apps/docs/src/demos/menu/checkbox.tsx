import { Button } from "@compose/ui/components/button";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "@compose/ui/components/menu";

export default function MenuCheckboxes() {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="raised" />}>Calendar view</MenuTrigger>
      <MenuPopup>
        <MenuCheckboxItem defaultChecked>Weekends</MenuCheckboxItem>
        <MenuCheckboxItem>Week numbers</MenuCheckboxItem>
        <MenuCheckboxItem defaultChecked variant="switch">
          Declined events
        </MenuCheckboxItem>
      </MenuPopup>
    </Menu>
  );
}
