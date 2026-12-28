import { Button } from "@compose/ui/components/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@compose/ui/components/menu";

export default function MenuRadios() {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="raised" />}>Sort by</MenuTrigger>
      <MenuPopup>
        <MenuRadioGroup defaultValue="newest">
          <MenuRadioItem value="newest">Newest first</MenuRadioItem>
          <MenuRadioItem value="oldest">Oldest first</MenuRadioItem>
          <MenuRadioItem value="name">Name</MenuRadioItem>
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}
