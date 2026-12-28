import { ArchiveIcon, MailIcon, TrashIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from "@compose/ui/components/toolbar";

export default function ToolbarDemo() {
  return (
    <Toolbar aria-label="Message actions">
      <ToolbarGroup>
        <ToolbarButton render={<Button aria-label="Archive" size="icon" variant="ghost" />}>
          <ArchiveIcon />
        </ToolbarButton>
        <ToolbarButton render={<Button aria-label="Delete" size="icon" variant="ghost" />}>
          <TrashIcon />
        </ToolbarButton>
      </ToolbarGroup>
      <ToolbarSeparator />
      <ToolbarButton render={<Button variant="ghost" />}>
        <MailIcon /> Mark as unread
      </ToolbarButton>
    </Toolbar>
  );
}
