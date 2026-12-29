import {
  ArchiveFilledIcon,
  ArchiveIcon,
  BadgeCheckFilledIcon,
  BadgeCheckIcon,
  BellFilledIcon,
  BellIcon,
  CalendarFilledIcon,
  CalendarIcon,
  ChartColumnIcon,
  ChartPieIcon,
  CircleUserFilledIcon,
  CircleUserIcon,
  ClockFilledIcon,
  ClockIcon,
  CompassFilledIcon,
  CompassIcon,
  EllipsisIcon,
  FileTextFilledIcon,
  FileTextIcon,
  HouseFilledIcon,
  HouseIcon,
  LayoutGridFilledIcon,
  LayoutGridIcon,
  MailFilledIcon,
  MailIcon,
  MegaphoneFilledIcon,
  MegaphoneIcon,
  PackageFilledIcon,
  PackageIcon,
  PlusIcon,
  RocketIcon,
  SearchIcon,
  SparklesFilledIcon,
  SparklesIcon,
  StarFilledIcon,
  StarIcon,
  UsersFilledIcon,
  UsersIcon,
  WrenchIcon,
} from "@compose/symbols/unicode";
import { Kbd } from "@compose/ui/components/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuDot,
  SidebarMenuItem,
  SidebarPanel,
  SidebarRail,
  SidebarSeparator,
  SidebarStrip,
  SidebarTrigger,
  useSidebar,
} from "@compose/ui/components/sidebar";
import { useState, type ComponentProps, type ComponentType } from "react";

type Icon = ComponentType<{ "aria-hidden"?: "true" }>;

interface Link {
  title: string;
  icon: Icon;
  /** Shown while the link is current, where the icon set has one. */
  filled?: Icon;
  count?: number;
  hasNews?: boolean;
}

interface DesignProps extends Pick<
  ComponentProps<typeof Sidebar>,
  "className" | "collapsible" | "side" | "variant"
> {
  current: string;
  linkTo: (title: string) => Partial<ComponentProps<typeof SidebarMenuButton>>;
}

const EXPLORE: Link[] = [
  { title: "Explore", icon: CompassIcon, filled: CompassFilledIcon },
  { title: "Featured", icon: BadgeCheckIcon, filled: BadgeCheckFilledIcon },
  { title: "New", icon: SparklesIcon, filled: SparklesFilledIcon },
  { title: "Getting started", icon: RocketIcon },
];
const TOPICS: Link[] = [
  { title: "Reporting", icon: ChartPieIcon },
  { title: "Internal tools", icon: WrenchIcon },
  { title: "Sales", icon: ChartColumnIcon },
  { title: "Marketing", icon: MegaphoneIcon, filled: MegaphoneFilledIcon },
  { title: "Product", icon: PackageIcon, filled: PackageFilledIcon },
];
const AREAS: Link[] = [
  { title: "Dashboard", icon: HouseIcon, filled: HouseFilledIcon },
  { title: "Reports", icon: ChartColumnIcon },
  { title: "Mail", icon: MailIcon, filled: MailFilledIcon },
  { title: "Alerts", icon: BellIcon, filled: BellFilledIcon, hasNews: true },
];
const PAGES: Link[] = [
  { title: "Overview", icon: LayoutGridIcon, filled: LayoutGridFilledIcon },
  { title: "Calendar", icon: CalendarIcon, filled: CalendarFilledIcon },
  { title: "Favorites", icon: StarIcon, filled: StarFilledIcon, count: 10 },
  { title: "Assistant", icon: SparklesIcon, filled: SparklesFilledIcon },
];
const SPACES: Link[] = [
  { title: "Personal", icon: CircleUserIcon, filled: CircleUserFilledIcon },
  { title: "Creative team", icon: UsersIcon, filled: UsersFilledIcon, count: 12 },
];
const OTHERS: Link[] = [
  { title: "Documents", icon: FileTextIcon, filled: FileTextFilledIcon },
  { title: "Urgent", icon: ClockIcon, filled: ClockFilledIcon },
  { title: "Archive", icon: ArchiveIcon, filled: ArchiveFilledIcon },
];

/** The page each design opens on. */
export const START = { tiles: "Explore", panel: "Overview" };

interface MenuProps extends Pick<DesignProps, "current" | "linkTo"> {
  links: Link[];
  variant: ComponentProps<typeof SidebarMenuButton>["variant"];
}

function Menu({ current, links, linkTo, variant }: MenuProps) {
  return (
    <SidebarMenu>
      {links.map(({ count, filled, icon, title }) => {
        const Shown = (title === current && filled) || icon;
        return (
          <SidebarMenuItem key={title}>
            <SidebarMenuButton size="md" tooltip={title} variant={variant} {...linkTo(title)}>
              <Shown />
              <span>{title}</span>
            </SidebarMenuButton>
            {count && <SidebarMenuBadge>{count}</SidebarMenuBadge>}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function Search({ className }: { className: string }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton className={className} size="md" tooltip="Search">
          <SearchIcon />
          <span>Search</span>
          <Kbd className="ms-auto group-data-[collapsible=icon]:hidden">⌘K</Kbd>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** The current item is a raised tile, and the search is a field. */
export function Tiles({ current, linkTo, ...props }: DesignProps) {
  return (
    <Sidebar {...props}>
      <SidebarHeader className="gap-3.5 pt-6">
        <div className="flex h-8 items-center gap-1.5 ps-1.5 group-data-[collapsible=icon]:ps-0">
          <span className="grid size-5 shrink-0 place-items-center rounded-sm bg-primary text-xs text-primary-foreground group-data-[collapsible=icon]:hidden">
            O
          </span>
          <span className="group-data-[collapsible=icon]:hidden">Oculis</span>
          {props.collapsible !== "none" && (
            <SidebarTrigger className="ms-auto group-data-[collapsible=icon]:ms-0" />
          )}
        </div>
        <Search className="bg-field shadow-[inset_0_0_0_1px_var(--field-edge)] hover:bg-field-hover" />
      </SidebarHeader>
      <SidebarContent className="pt-5.5" render={<nav aria-label="Main" />}>
        <SidebarGroup>
          <Menu current={current} links={EXPLORE} linkTo={linkTo} variant="raised" />
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup>
          <Menu current={current} links={TOPICS} linkTo={linkTo} variant="raised" />
        </SidebarGroup>
      </SidebarContent>
      {props.collapsible !== "none" && <SidebarRail />}
    </Sidebar>
  );
}

/** A strip of areas that stays, beside a panel of pages that closes. */
export function Panel({ current, linkTo, side, ...props }: Omit<DesignProps, "collapsible">) {
  const [area, setArea] = useState("Dashboard");
  const { isMobile, open, setOpen } = useSidebar();

  const strip = (
    <SidebarStrip className="pt-6" key="strip" render={<nav aria-label="Areas" />}>
      <SidebarMenu className="gap-4 px-2">
        <SidebarMenuItem>
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            A
          </span>
        </SidebarMenuItem>
        {AREAS.map(({ filled, hasNews, icon, title }) => {
          const Shown = (title === area && filled) || icon;
          return (
            <SidebarMenuItem key={title}>
              <SidebarMenuButton
                aria-pressed={title === area}
                isActive={title === area}
                onClick={() => {
                  setArea(title);
                  if (!isMobile && !open) setOpen(true);
                }}
                tooltip={title}
                variant="filled"
              >
                <Shown />
                <span>{title}</span>
              </SidebarMenuButton>
              {hasNews && <SidebarMenuDot label="New alerts" />}
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarStrip>
  );

  const panel = (
    <SidebarPanel
      className={side === "right" ? "border-e bg-popover" : "border-s bg-popover"}
      key="panel"
    >
      <SidebarHeader className="gap-3.5 pt-6">
        <div className="flex h-8 items-center justify-between ps-2">
          <h2>{area}</h2>
          <SidebarTrigger />
        </div>
        <Search className="bg-popover shadow-[0_0_0_1px_var(--sidebar-border),var(--elevation-raised)]" />
      </SidebarHeader>
      <SidebarContent className="pt-5.5" render={<nav aria-label={area} />}>
        <SidebarGroup>
          <Menu current={current} links={PAGES} linkTo={linkTo} variant="filled" />
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Spaces</SidebarGroupLabel>
          <SidebarGroupAction aria-label="Space options">
            <EllipsisIcon />
          </SidebarGroupAction>
          <SidebarGroupAction aria-label="Add a space">
            <PlusIcon />
          </SidebarGroupAction>
          <Menu current={current} links={SPACES} linkTo={linkTo} variant="filled" />
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Others</SidebarGroupLabel>
          <Menu current={current} links={OTHERS} linkTo={linkTo} variant="filled" />
        </SidebarGroup>
      </SidebarContent>
    </SidebarPanel>
  );

  return (
    <Sidebar collapsible="panel" side={side} {...props}>
      {side === "right" ? [panel, strip] : [strip, panel]}
      <SidebarRail />
    </Sidebar>
  );
}
