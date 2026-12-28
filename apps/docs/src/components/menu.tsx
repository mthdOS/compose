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
import type { Group } from "@/lib/pages";

/** The navigation on narrow screens. */
export function Menu({ groups, path }: { groups: Group[]; path: string }) {
  return (
    <Drawer position="right">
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
                        aria-current={path === link.href ? "page" : undefined}
                        className="block py-2.5 text-muted-foreground text-ui aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                        href={link.href}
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
