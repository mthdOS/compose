import { Button } from "@compose/ui/components/button";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "@compose/ui/components/menu";

export default function MenuWithSubmenu() {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="raised" />}>File</MenuTrigger>
      <MenuPopup>
        <MenuItem>Rename</MenuItem>
        <MenuSub>
          <MenuSubTrigger>Move to</MenuSubTrigger>
          <MenuSubPopup>
            <MenuItem>Marketing</MenuItem>
            <MenuItem>Research</MenuItem>
          </MenuSubPopup>
        </MenuSub>
      </MenuPopup>
    </Menu>
  );
}
