import { Button } from "@compose/ui/components/button";
import { Menu, MenuItem, MenuPopup, MenuShortcut, MenuTrigger } from "@compose/ui/components/menu";

export default function MenuShortcuts() {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="raised" />}>Edit</MenuTrigger>
      <MenuPopup>
        <MenuItem>
          Undo <MenuShortcut>⌘Z</MenuShortcut>
        </MenuItem>
        <MenuItem>
          Copy <MenuShortcut>⌘C</MenuShortcut>
        </MenuItem>
        <MenuItem>
          Paste <MenuShortcut>⌘V</MenuShortcut>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
