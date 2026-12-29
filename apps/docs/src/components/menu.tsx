import { MenuIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";
import {
  Drawer,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@compose/ui/components/drawer";
import { SidebarContent } from "@compose/ui/components/sidebar";
import { useState } from "react";
import type { Group } from "@/lib/pages";
import { Links } from "./links";

/** The navigation on narrow screens. */
export function Menu({ groups, path }: { groups: Group[]; path: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer onOpenChange={setOpen} open={open} position="right">
      <DrawerTrigger render={<Button aria-label="Open menu" size="icon-lg" variant="ghost" />}>
        <MenuIcon />
      </DrawerTrigger>
      {/* `data-mobile` gives the links the height of a fingertip. */}
      <DrawerPopup
        className="[--sidebar-foreground:var(--muted-foreground)]"
        data-mobile="true"
        showCloseButton
      >
        <DrawerHeader>
          <DrawerTitle className="font-normal font-serif">Compose</DrawerTitle>
        </DrawerHeader>
        <SidebarContent className="px-4 pt-0 pb-6" render={<nav aria-label="Main" />}>
          <Links groups={groups} onNavigate={() => setOpen(false)} path={path} />
        </SidebarContent>
      </DrawerPopup>
    </Drawer>
  );
}
