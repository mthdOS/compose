import { SearchIcon } from "@compose/symbols/unicode";
import { Kbd } from "@compose/ui/components/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@compose/ui/components/sidebar";
import type { ReactNode } from "react";
import type { Group } from "@/lib/pages";
import { Links } from "./links";

interface NavigationProps {
  groups: Group[];
  path: string;
  logo?: ReactNode;
  view?: ReactNode;
}

/** The sidebar, from `lg`. It has no fill of its own, so the page shows through. */
export function Navigation({ groups, logo, path, view }: NavigationProps) {
  return (
    <Sidebar
      className="sticky top-0 h-(--screen) w-auto border-0 bg-transparent ps-5 pe-4 pt-24 pb-8 [--sidebar-foreground:var(--muted-foreground)]"
      collapsible="none"
    >
      <SidebarHeader className="gap-6 py-0">
        <a className="w-fit text-foreground" href="/">
          {logo}
        </a>
        <button
          className="-mx-2 flex h-8 cursor-pointer items-center gap-2 bg-field px-2 text-sm text-muted-foreground transition-colors duration-(--duration-control) hover:text-foreground"
          data-search
          type="button"
        >
          <SearchIcon aria-hidden="true" className="size-4 [font-weight:var(--icon-weight)]" />
          Search
          <Kbd className="ms-auto bg-transparent">⌘K</Kbd>
        </button>
      </SidebarHeader>
      <SidebarContent className="mt-5 pt-0 pb-6" data-nav-scroll render={<nav aria-label="Main" />}>
        <Links groups={groups} path={path} />
      </SidebarContent>
      <SidebarFooter className="items-start px-0 pt-4 pb-0">{view}</SidebarFooter>
    </Sidebar>
  );
}
