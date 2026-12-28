import MenuIcon from "@compose/symbols/icons/bars-three";
import { Button } from "@compose/ui/components/button";
import {
  Drawer,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@compose/ui/components/drawer";
import { useState } from "react";
import { pageOf } from "@/lib/address";
import { currentOf, targetOf } from "@/lib/follow";
import type { Group } from "@/lib/pages";

/** The address of the link whose part of the page is on screen. Most pages have only the one link. */
function currentHref(groups: Group[]): string {
  const parts = groups.flatMap(({ links }) =>
    links.flatMap(({ href }) => {
      const target = targetOf(href);
      return target ? [{ href, target }] : [];
    }),
  );
  const current = currentOf(parts.map(({ target }) => target));
  return parts.find(({ target }) => target === current)?.href ?? pageOf(location.pathname);
}

/** The navigation on narrow screens. */
export function Menu({ groups }: { groups: Group[] }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string>();

  /** The page cannot scroll behind the open menu, so the current link is worked out once, as it opens. */
  function change(next: boolean) {
    if (next) setCurrent(currentHref(groups));
    setOpen(next);
  }

  return (
    <Drawer onOpenChange={change} open={open} position="right">
      <DrawerTrigger render={<Button aria-label="Open menu" size="icon-lg" variant="ghost" />}>
        <MenuIcon />
      </DrawerTrigger>
      <DrawerPopup showCloseButton>
        <DrawerHeader>
          <DrawerTitle className="font-normal font-serif">Compose</DrawerTitle>
        </DrawerHeader>
        <DrawerPanel>
          <nav aria-label="Main">
            {groups.map((group) => (
              <section className="not-first:mt-6" key={group.title}>
                <h2 className="mb-1 text-muted-foreground text-xs">{group.title}</h2>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a
                        aria-current={current === link.href ? "page" : undefined}
                        className="block py-2.5 text-muted-foreground text-ui aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                        href={link.href}
                        onClick={() => setOpen(false)}
                      >
                        {link.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </DrawerPanel>
      </DrawerPopup>
    </Drawer>
  );
}
