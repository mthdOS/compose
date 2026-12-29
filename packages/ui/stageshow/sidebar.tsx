import {
  BellIcon,
  FolderIcon,
  InboxIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  UserIcon,
} from "@compose/symbols/unicode";
import { Kbd } from "@compose/ui/components/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarPageTrigger,
  SidebarTrigger,
} from "@compose/ui/components/sidebar";
import { Switch } from "@compose/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { trackPointerFocus } from "@compose/ui/lib/focus";
import { trackScrolling } from "@compose/ui/lib/scrollbar";
import { Agentation } from "agentation";
import { StrictMode, useState, type ComponentProps, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { Panel, START, Tiles } from "./designs";
import { Guides } from "./guides";
import "./styles.css";

type Look = NonNullable<ComponentProps<typeof Sidebar>["variant"]>;
type Closing = Exclude<ComponentProps<typeof Sidebar>["collapsible"], "panel" | undefined>;
type Design = "line" | "tiles" | "panel";
type Flavour = "base" | "pages" | "studio";
type Side = NonNullable<ComponentProps<typeof Sidebar>["side"]>;

const WORKSPACE = [
  { title: "Inbox", icon: InboxIcon, count: 12 },
  { title: "People", icon: UserIcon },
  { title: "Alerts", icon: BellIcon },
  { title: "Settings", icon: SettingsIcon },
];
const PROJECTS = ["Brand refresh", "Launch", "Quarterly review of the design system"];
const ARCHIVE = Array.from({ length: 40 }, (_, index) => `Project ${index + 1}`);

interface ChoiceProps<T extends string> {
  label: string;
  /** Each value with the word that names it. */
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}

function Choice<T extends string>({ label, onChange, options, value }: ChoiceProps<T>) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <ToggleGroup
        aria-label={label}
        onValueChange={(next) => next[0] && onChange(next[0] as T)}
        value={[value]}
      >
        {(Object.entries(options) as [T, string][]).map(([key, title]) => (
          <ToggleGroupItem key={key} value={key}>
            {title}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

interface OptionProps {
  label: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

function Option({ isOn, label, onChange }: OptionProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Switch checked={isOn} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

/** One app that uses every part of the sidebar, with the settings to QA it in its own page. */
function Stage() {
  const [current, setCurrent] = useState("Inbox");
  const [design, setDesign] = useState<Design>("line");
  const [look, setLook] = useState<Look>("sidebar");
  const [closing, setClosing] = useState<Closing>("offcanvas");
  const [side, setSide] = useState<Side>("left");
  const [hasIcons, setIcons] = useState(true);
  const [isLong, setLong] = useState(false);
  const [isLoading, setLoading] = useState(false);
  const [isRightToLeft, setRightToLeft] = useState(false);
  const [isDark, setDark] = useState(false);
  const [isStill, setStill] = useState(false);
  const [hasGuides, setGuides] = useState(false);
  const [flavour, setFlavour] = useState<Flavour>("base");

  const root = document.documentElement;
  const linkTo = (title: string) => ({
    "aria-current": title === current ? ("page" as const) : undefined,
    isActive: title === current,
    onClick: (event: MouseEvent) => {
      event.preventDefault();
      setCurrent(title);
    },
    render: <a href={`#${title}`} />,
  });

  const line = (
    <Sidebar
      className={closing === "none" ? "sticky top-0 h-(--screen) shrink-0" : undefined}
      collapsible={closing}
      side={side}
      variant={look}
    >
      <SidebarHeader className="pt-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg">
              <span className="grid size-5 shrink-0 place-items-center rounded-sm bg-primary text-xs text-primary-foreground">
                A
              </span>
              <span>Acme</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Search">
              <SearchIcon />
              <span>Search</span>
              <Kbd className="ms-auto bg-transparent px-0">⌘K</Kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="pt-5.5" render={<nav aria-label="Main" />}>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {WORKSPACE.map(({ count, icon: Icon, title }) => (
              <SidebarMenuItem key={title}>
                <SidebarMenuButton tooltip={title} {...linkTo(title)}>
                  {(hasIcons || closing === "icon") && <Icon />}
                  <span>{title}</span>
                </SidebarMenuButton>
                {count && <SidebarMenuBadge>{count}</SidebarMenuBadge>}
              </SidebarMenuItem>
            ))}
            <SidebarMenuItem>
              <SidebarMenuButton disabled tooltip="Billing">
                {(hasIcons || closing === "icon") && <FolderIcon />}
                <span>Billing, for owners only</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarGroupAction aria-label="Add a project">
            <PlusIcon />
          </SidebarGroupAction>
          <SidebarMenu>
            {isLoading ? (
              PROJECTS.map((title) => (
                <SidebarMenuItem key={title}>
                  <SidebarMenuSkeleton showIcon />
                </SidebarMenuItem>
              ))
            ) : (
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="All projects" {...linkTo("All projects")}>
                  {(hasIcons || closing === "icon") && <FolderIcon />}
                  <span>All projects</span>
                </SidebarMenuButton>
                <SidebarMenuAction aria-label="Add to all projects" showOnHover>
                  <PlusIcon />
                </SidebarMenuAction>
                <SidebarMenuSub>
                  {PROJECTS.map((title) => (
                    <SidebarMenuSubItem key={title}>
                      <SidebarMenuSubButton {...linkTo(title)}>
                        <span>{title}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroup>
        {isLong && (
          <SidebarGroup>
            <SidebarGroupLabel>Archive</SidebarGroupLabel>
            <SidebarMenu>
              {ARCHIVE.map((title) => (
                <SidebarMenuItem key={title}>
                  <SidebarMenuButton tooltip={title} {...linkTo(title)}>
                    {(hasIcons || closing === "icon") && <FolderIcon />}
                    <span>{title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="pb-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Account">
              <UserIcon />
              <span>Account</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      {closing !== "none" && <SidebarRail />}
    </Sidebar>
  );

  const shared = { current, linkTo, side, variant: look };
  const sidebar = {
    line,
    panel: <Panel {...shared} />,
    tiles: (
      <Tiles
        {...shared}
        className={closing === "none" ? "sticky top-0 h-(--screen) shrink-0" : undefined}
        collapsible={closing}
      />
    ),
  }[design];

  // On the same side as the sidebar, so it has little way to go.
  const space = side === "left" ? "me-3" : "ms-3";
  const isOnPage = design === "line" && closing !== "none";
  const isInSidebar = design === "panel" || (design === "tiles" && closing === "offcanvas");
  const toggle = isOnPage ? (
    <SidebarTrigger className={space} />
  ) : (
    isInSidebar && <SidebarPageTrigger className={space} />
  );

  return (
    <SidebarProvider>
      {side === "left" && sidebar}
      <SidebarInset className="min-w-0 gap-8 p-6">
        <header className="flex items-center">
          {side === "left" && toggle}
          <h1 className="me-auto font-serif text-2xl">{current}</h1>
          {side === "right" && toggle}
        </header>
        <div className="flex flex-wrap gap-6">
          <Choice
            label="Design"
            onChange={(next) => {
              setDesign(next);
              setCurrent(next === "line" ? "Inbox" : START[next]);
            }}
            options={{ line: "Line", tiles: "Tiles", panel: "Strip and panel" }}
            value={design}
          />
          <Choice
            label="Look"
            onChange={setLook}
            options={{ sidebar: "Sidebar", floating: "Floating", inset: "Inset" }}
            value={look}
          />
          {design !== "panel" && (
            <Choice
              label="Closes to"
              onChange={setClosing}
              options={{ offcanvas: "Nothing", icon: "Icons", none: "Never" }}
              value={closing}
            />
          )}
          <Choice
            label="Side"
            onChange={setSide}
            options={{ left: "Left", right: "Right" }}
            value={side}
          />
          <Choice
            label="Flavour"
            onChange={(next) => {
              setFlavour(next);
              if (next === "base") delete root.dataset.flavour;
              else root.dataset.flavour = next;
            }}
            options={{ base: "Base", pages: "Pages", studio: "Studio" }}
            value={flavour}
          />
        </div>
        <div className="flex flex-wrap gap-6">
          <Option isOn={hasIcons} label="Icons" onChange={setIcons} />
          <Option isOn={isLong} label="Many links" onChange={setLong} />
          <Option isOn={isLoading} label="Loading" onChange={setLoading} />
          <Option
            isOn={isRightToLeft}
            label="Right to left"
            onChange={(isOn) => {
              setRightToLeft(isOn);
              root.dir = isOn ? "rtl" : "ltr";
            }}
          />
          <Option
            isOn={isDark}
            label="Dark"
            onChange={(isOn) => {
              setDark(isOn);
              root.classList.toggle("dark", isOn);
            }}
          />
          <Option
            isOn={isStill}
            label="No motion"
            onChange={(isOn) => {
              setStill(isOn);
              if (isOn) root.dataset.motion = "still";
              else delete root.dataset.motion;
            }}
          />
          <Option isOn={hasGuides} label="Center lines" onChange={setGuides} />
        </div>
        {/* Taller than the window, to show that the sidebar stays while the page scrolls. */}
        <div className="flex flex-col gap-4">
          {Array.from({ length: 16 }, (_, index) => (
            <div className="h-24 border" key={index} />
          ))}
        </div>
      </SidebarInset>
      {side === "right" && sidebar}
      {hasGuides && <Guides />}
      {import.meta.env.DEV && <Agentation endpoint="http://localhost:4747" />}
    </SidebarProvider>
  );
}

trackPointerFocus();
trackScrolling();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Stage />
  </StrictMode>,
);
