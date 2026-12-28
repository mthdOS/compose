import {
  ContextMenu,
  ContextMenuPopup,
  ContextMenuTrigger,
} from "@compose/ui/components/context-menu";
import { MenuItem, MenuSeparator } from "@compose/ui/components/menu";

export default function ContextMenuDemo() {
  return (
    <ContextMenu>
      <ContextMenuTrigger className="grid h-32 w-full max-w-80 place-items-center border border-dashed text-meta text-muted-foreground">
        Right-click, or touch and hold
      </ContextMenuTrigger>
      <ContextMenuPopup>
        <MenuItem>Rename</MenuItem>
        <MenuItem>Duplicate</MenuItem>
        <MenuSeparator />
        <MenuItem variant="destructive">Move to trash</MenuItem>
      </ContextMenuPopup>
    </ContextMenu>
  );
}
