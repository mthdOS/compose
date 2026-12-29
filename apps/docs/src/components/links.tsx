import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@compose/ui/components/sidebar";
import { useSyncExternalStore } from "react";
import { get, subscribe } from "@/lib/current";
import type { Group } from "@/lib/pages";

interface LinksProps {
  groups: Group[];
  /** The page's own address, which marks its link until the reader goes somewhere else. */
  path: string;
  onNavigate?: () => void;
}

/** Every page by group, for the sidebar and for the menu on narrow screens. */
export function Links({ groups, onNavigate, path }: LinksProps) {
  const current = useSyncExternalStore(
    subscribe,
    () => get() ?? path,
    () => path,
  );
  return groups.map((group) => (
    <SidebarGroup className="px-0" key={group.title}>
      <SidebarGroupLabel render={<h2 />}>{group.title}</SidebarGroupLabel>
      <SidebarMenu>
        {group.links.map(({ href, title }) => {
          const isCurrent = href === current;
          // A link to a part of a page is current, but it isn't the page.
          const kind = href.includes("#") ? "true" : "page";
          return (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton
                aria-current={isCurrent ? kind : undefined}
                isActive={isCurrent}
                onClick={onNavigate}
                render={<a href={href} />}
              >
                {title}
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  ));
}
