import { InboxIcon } from "@compose/symbols/unicode";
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
  SidebarMenuDot,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarPanel,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarStrip,
  SidebarPageTrigger,
  SidebarTrigger,
} from "@compose/ui/components/sidebar";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@compose/ui/components/menu";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server.browser";
import { afterEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectAccessible, settle } from "./axe";

const WIDTH = 256;

interface AppProps extends Pick<
  ComponentProps<typeof Sidebar>,
  "collapsible" | "side" | "variant"
> {
  dir?: "ltr" | "rtl";
  /** How many links the sidebar has. */
  links?: number;
}

/** An app whose page is taller than the window. */
function App({ collapsible, dir = "ltr", links = 3, side = "left", variant }: AppProps) {
  const sidebar = (
    <Sidebar collapsible={collapsible} side={side} variant={variant}>
      <SidebarHeader>Acme</SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main">
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarMenu>
              {Array.from({ length: links }, (_, index) => (
                <SidebarMenuItem key={index}>
                  <SidebarMenuButton render={<a href={`#${index}`} />}>
                    Page {index + 1}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter>Account</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
  return (
    <div dir={dir}>
      <SidebarProvider>
        {side === "left" && sidebar}
        <SidebarInset>
          <SidebarTrigger />
          <div style={{ height: 3000 }}>Content</div>
        </SidebarInset>
        {side === "right" && sidebar}
      </SidebarProvider>
    </div>
  );
}

const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot=sidebar-${name}]`)!;
const boxOf = (name: string) => slot(name).getBoundingClientRect();
// The rail has the same name, but it is for the pointer only.
const trigger = () => slot("trigger");
const state = () => document.querySelector<HTMLElement>("[data-slot=sidebar]")!.dataset.state;

afterEach(() => {
  document.cookie = "sidebar_state=; path=/; max-age=0";
  window.scrollTo(0, 0);
});

test("stays in view while the page scrolls", () => {
  render(<App />);
  window.scrollTo(0, 1000);
  expect(window.scrollY).toBe(1000);
  expect(boxOf("container")).toMatchObject({ height: window.innerHeight, top: 0 });
});

test("only the links scroll when there are more than fit", async () => {
  render(<App links={60} />);
  expect(boxOf("header").top).toBeGreaterThanOrEqual(0);
  expect(boxOf("footer").bottom).toBeLessThanOrEqual(window.innerHeight);
  act(() => screen.getByRole("link", { name: "Page 60" }).focus());
  const link = screen.getByRole("link", { name: "Page 60" });
  await waitFor(() =>
    expect(link.getBoundingClientRect().bottom).toBeLessThanOrEqual(boxOf("footer").top),
  );
  expect(window.scrollY).toBe(0);
});

test("nothing in a closed sidebar can be reached, and the rail still opens it", async () => {
  render(<App />);
  expect(screen.getAllByRole("link")).toHaveLength(3);
  await userEvent.click(trigger());
  await settle();
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  await userEvent.click(slot("rail"), { position: { x: 12, y: 300 } });
  await settle();
  expect(state()).toBe("expanded");
  expect(screen.getAllByRole("link")).toHaveLength(3);
});

test("a sidebar closed to icons keeps its links", async () => {
  render(<App collapsible="icon" />);
  await userEvent.click(trigger());
  await settle();
  expect(boxOf("container").width).toBe(48);
  expect(screen.getAllByRole("link")).toHaveLength(3);
});

test("a saved strip of icons shows at once when the page loads", async () => {
  const container = document.createElement("div");
  container.innerHTML = renderToString(<App collapsible="icon" />);
  document.body.append(container);
  document.cookie = "sidebar_state=false; path=/";
  const root = await act(async () => hydrateRoot(container, <App collapsible="icon" />));
  try {
    expect(boxOf("container").width).toBe(48);
    expect(boxOf("menu-button").width).toBe(32);
    // The fade at each end of the list is an animation too, but the scroll moves it, not time.
    const sliding = document.getAnimations().filter((each) => each instanceof CSSTransition);
    expect(sliding).toEqual([]);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

test("a server-rendered page takes the saved state, and the first press opens it", async () => {
  const container = document.createElement("div");
  container.innerHTML = renderToString(<App />);
  document.body.append(container);
  document.cookie = "sidebar_state=false; path=/";
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const root = await act(async () => hydrateRoot(container, <App />));
  try {
    expect(error).not.toHaveBeenCalled();
    expect(state()).toBe("collapsed");
    // It takes its place at once: only a change someone makes is animated.
    expect(boxOf("gap").width).toBe(0);
    await userEvent.click(trigger());
    await settle();
    expect(state()).toBe("expanded");
    expect(boxOf("gap").width).toBe(WIDTH);
  } finally {
    error.mockRestore();
    act(() => root.unmount());
    container.remove();
  }
});

test.each([
  { dir: "ltr", side: "left", atLeft: true },
  { dir: "ltr", side: "right", atLeft: false },
  { dir: "rtl", side: "left", atLeft: false },
  { dir: "rtl", side: "right", atLeft: true },
] as const)("side $side in $dir opens on its edge and closes past it", async (options) => {
  const { atLeft, dir, side } = options;
  render(<App dir={dir} side={side} />);
  // Firefox and Chromium count a scrollbar in innerWidth.
  const { clientWidth } = document.documentElement;
  expect(boxOf("container").left).toBe(atLeft ? 0 : clientWidth - WIDTH);
  expect(boxOf("inset").left).toBe(atLeft ? WIDTH : 0);
  await userEvent.click(trigger());
  await settle();
  expect(boxOf("container").left).toBe(atLeft ? -WIDTH : clientWidth);
  expect(boxOf("inset").width).toBe(clientWidth);
  expect(document.documentElement.scrollWidth).toBe(clientWidth);
});

test("the trigger says whether the sidebar is open", async () => {
  render(<App />);
  expect(trigger()).toHaveAttribute("aria-expanded", "true");
  await userEvent.click(trigger());
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
});

test("closing slides, and is instant when motion is off", async () => {
  const widthsWhileClosing = async () => {
    const widths = new Set<number>();
    let isWatching = true;
    const watch = () => {
      widths.add(boxOf("gap").width);
      if (isWatching) requestAnimationFrame(watch);
    };
    // Before the press, because on a busy machine the slide can end before the press returns.
    watch();
    await userEvent.click(trigger());
    await settle();
    isWatching = false;
    return [...widths].filter((width) => width > 0 && width < WIDTH);
  };
  const { unmount } = render(<App />);
  expect((await widthsWhileClosing()).length).toBeGreaterThan(0);
  unmount();
  document.cookie = "sidebar_state=; path=/; max-age=0";
  document.documentElement.dataset.motion = "still";
  try {
    render(<App />);
    expect(await widthsWhileClosing()).toEqual([]);
  } finally {
    delete document.documentElement.dataset.motion;
  }
});

test("an inset page has an edge", () => {
  render(<App variant="inset" />);
  const { borderTopWidth, borderTopColor } = getComputedStyle(slot("inset"));
  expect(Number.parseFloat(borderTopWidth)).toBeGreaterThan(0);
  expect(borderTopColor).toBe(getComputedStyle(slot("inset")).borderInlineStartColor);
});

test.each(["sidebar", "floating", "inset"] as const)(
  "the %s look is accessible in light and dark",
  async (variant) => {
    render(<App variant={variant} />);
    await expectAccessible(document.body);
    document.documentElement.classList.add("dark");
    await expectAccessible(document.body);
  },
);

/** Links in two groups, where pressing one makes it current. */
function Links({ start = "Page 1", count = 3 }: { start?: string; count?: number }) {
  const [current, setCurrent] = useState(start);
  const item = (title: string) => (
    <SidebarMenuItem key={title}>
      <SidebarMenuButton isActive={title === current} onClick={() => setCurrent(title)}>
        {title}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
  return (
    <Sidebar className="fixed top-0 h-(--screen)" collapsible="none">
      <SidebarContent render={<nav aria-label="Main" />}>
        <SidebarGroup>
          <SidebarMenu>{item("First")}</SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarMenu>
            {Array.from({ length: count }, (_, index) => item(`Page ${index + 1}`))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

/** How far the line is below the top of the current item. At rest it is always the same. */
const restOf = (name: string) =>
  slot("marker").getBoundingClientRect().top -
  screen.getByRole("button", { name }).getBoundingClientRect().top;

test("a sidebar that never closes needs no provider", () => {
  render(<Links />);
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
});

test("the line slides to the new item from where it was, across groups", async () => {
  render(<Links />);
  const before = slot("marker").getBoundingClientRect().top;
  const rest = restOf("Page 1");
  act(() => screen.getByRole("button", { name: "First" }).click());
  expect(slot("marker").getBoundingClientRect().top).toBeCloseTo(before, 0);
  await settle();
  expect(restOf("First")).toBeCloseTo(rest, 1);
  expect(document.querySelectorAll("[data-slot=sidebar-marker]")).toHaveLength(1);
});

test("the current item is brought into view without moving the page", () => {
  render(
    <>
      <Links count={80} start="Page 80" />
      <div style={{ height: 3000 }} />
    </>,
  );
  const { bottom, top } = slot("marker").getBoundingClientRect();
  expect(top).toBeGreaterThanOrEqual(0);
  expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  expect(slot("content").scrollTop).toBeGreaterThan(0);
  expect(window.scrollY).toBe(0);
});

test("a name too long for one line wraps, and nothing covers it", () => {
  render(
    <Sidebar collapsible="none">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton>Quarterly review of the whole design system</SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton>Next</SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </Sidebar>,
  );
  const text = document.createRange();
  text.selectNodeContents(screen.getByRole("button", { name: /Quarterly/ }));
  const next = screen.getByRole("button", { name: "Next" }).getBoundingClientRect();
  expect(text.getBoundingClientRect().height).toBeGreaterThan(30);
  expect(text.getBoundingClientRect().bottom).toBeLessThanOrEqual(next.top);
});

test("a separator keeps to the list, and an icon is as tall as the text beside it", () => {
  render(
    <Sidebar collapsible="none">
      <SidebarContent>
        <SidebarMenuButton>
          <InboxIcon /> Inbox
        </SidebarMenuButton>
        <SidebarSeparator />
      </SidebarContent>
    </Sidebar>,
  );
  expect(slot("content").scrollWidth).toBe(slot("content").clientWidth);
  expect(boxOf("menu-button").height).toBe(28);
  expect(screen.getByRole("button").querySelector("svg")!.getBoundingClientRect().width).toBe(16);
});

// A menu trigger gives it a slot of its own.
const action = () => document.querySelector<HTMLElement>("[data-sidebar=menu-action]")!;

const middleOf = (element: Element) => {
  const { height, top } = element.getBoundingClientRect();
  return top + height / 2;
};

/** The middle of the first line, which is not the middle of the button when the name wraps. */
const firstLineOf = (element: Element) => {
  const text = document.createRange();
  text.selectNodeContents(element);
  const [{ height, top }] = text.getClientRects();
  return top + height / 2;
};

interface ProjectsProps extends Pick<
  ComponentProps<typeof Sidebar>,
  "className" | "collapsible" | "side" | "variant"
> {
  current?: string;
  name?: string;
  size?: ComponentProps<typeof SidebarMenuButton>["size"];
}

/** A sidebar with an item that has a badge, an action and sub-items. */
function Projects({
  current,
  name = "Projects of the whole design team",
  size,
  ...props
}: ProjectsProps) {
  return (
    <SidebarProvider>
      <Sidebar aria-label="Workspace" id="workspace" {...props}>
        <SidebarHeader>
          <input aria-label="Search" />
        </SidebarHeader>
        <SidebarContent render={<nav aria-label="Main" />}>
          <SidebarGroup>
            <SidebarGroupLabel>Work</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={current === "Projects"}
                  render={<a href="#projects" />}
                  size={size}
                >
                  <InboxIcon />
                  <span>{name}</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>12</SidebarMenuBadge>
                <Menu>
                  <MenuTrigger render={<SidebarMenuAction aria-label="More" showOnHover />}>
                    <InboxIcon />
                  </MenuTrigger>
                  <MenuPopup>
                    <MenuItem>Rename</MenuItem>
                  </MenuPopup>
                </Menu>
                <SidebarMenuSub>
                  {["Launch", "Quarterly review of the whole design system"].map((title) => (
                    <SidebarMenuSubItem key={title}>
                      <SidebarMenuSubButton href="#sub" isActive={title === current}>
                        <span>{title}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="People">
                  <InboxIcon />
                  <span>People</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <SidebarTrigger />
        <div aria-label="Note" contentEditable role="textbox" suppressContentEditableWarning />
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Runs `check` in a window as wide as a phone. */
async function onPhone(check: () => Promise<void>) {
  const { innerHeight, innerWidth } = window;
  await page.viewport(390, 844);
  try {
    await check();
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
}

test.each(["default", "sm", "md", "lg"] as const)(
  "in a %s row the badge and the action are level with the button, and clear of the name",
  async (size) => {
    const check = () => {
      const button = slot("menu-button");
      const line = firstLineOf(button.querySelector(":scope > span")!);
      expect(Math.abs(middleOf(slot("menu-badge")) - line)).toBeLessThanOrEqual(1);
      expect(Math.abs(middleOf(action()) - line)).toBeLessThanOrEqual(1);
      const name = button.querySelector(":scope > span")!.getBoundingClientRect();
      expect(name.right).toBeLessThanOrEqual(boxOf("menu-badge").left);
      expect(boxOf("menu-badge").right).toBeLessThanOrEqual(action().getBoundingClientRect().left);
      expect(action().getBoundingClientRect().width).toBeGreaterThanOrEqual(24);
    };
    const { unmount } = render(<Projects size={size} />);
    check();
    unmount();
    await onPhone(async () => {
      // A large row centers its content, so there the first line moves when the name wraps.
      render(<Projects name={size === "lg" ? "Projects" : undefined} size={size} />);
      await userEvent.click(trigger());
      await settle();
      check();
      expect(boxOf("menu-button").height).toBeGreaterThanOrEqual(44);
    });
  },
);

test("the names of sub-items start where the name of their parent does", () => {
  render(<Projects />);
  const parent = slot("menu-button").querySelector(":scope > span")!;
  const child = slot("menu-sub-button").querySelector(":scope > span")!;
  expect(child.getBoundingClientRect().left).toBeCloseTo(parent.getBoundingClientRect().left, 0);
});

test("the icons stay at the same height when the sidebar closes to a strip", async () => {
  render(<Projects collapsible="icon" size="lg" />);
  const icon = slot("menu-button").querySelector("svg")!;
  const before = middleOf(icon);
  await userEvent.click(trigger());
  await settle();
  expect(middleOf(icon)).toBeCloseTo(before, 0);
  expect(boxOf("menu-button").width).toBe(32);
});

test.each(["left", "right"] as const)(
  "an inset page keeps its gaps with the sidebar on the %s",
  async (side) => {
    render(<App side={side} variant="inset" />);
    const { clientWidth } = document.documentElement;
    const gaps = () => {
      const { left, right, top } = boxOf("inset");
      const near = side === "left" ? left : clientWidth - right;
      const far = side === "left" ? clientWidth - right : left;
      return { far, near, top };
    };
    expect(gaps()).toEqual({ far: 8, near: WIDTH, top: 8 });
    expect(Number.parseFloat(getComputedStyle(slot("inset")).borderTopWidth)).toBeGreaterThan(0);
    await userEvent.click(trigger());
    await settle();
    expect(gaps()).toEqual({ far: 8, near: 8, top: 8 });
  },
);

test("an action shown on hover stays while its menu is open", async () => {
  render(<Projects />);
  expect(getComputedStyle(action()).opacity).toBe("0");
  await userEvent.click(screen.getByRole("button", { name: "More" }));
  await userEvent.hover(await screen.findByRole("menuitem", { name: "Rename" }));
  await settle();
  expect(getComputedStyle(action()).opacity).toBe("1");
});

test("a name cut off by an ellipsis shows whole in a tooltip, and a name that fits has none", async () => {
  render(<Projects />);
  await userEvent.hover(screen.getByRole("button", { name: "People" }));
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(document.querySelector("[data-slot=tooltip-popup]")).toBeNull();
  await userEvent.hover(screen.getByRole("link", { name: /Quarterly/ }));
  await waitFor(
    () =>
      expect(document.querySelector("[data-slot=tooltip-popup]")).toHaveTextContent(
        "Quarterly review of the whole design system",
      ),
    { timeout: 3000 },
  );
});

test("in the strip, an item marks a current sub-item and opens its sub-items beside it", async () => {
  render(<Projects collapsible="icon" current="Launch" />);
  await userEvent.click(trigger());
  await settle();
  const item = slot("menu-button");
  expect(item.querySelector("[data-slot=sidebar-marker]")).toBeVisible();
  expect(item).toHaveAttribute("aria-expanded", "false");
  act(() => item.focus());
  await userEvent.keyboard("{ArrowRight}");
  const launch = await screen.findByRole("link", { name: "Launch" });
  await waitFor(() => expect(launch).toHaveFocus());
  await settle();
  expect(launch.getBoundingClientRect().left).toBeGreaterThan(boxOf("container").right);
  // Not the whole page: in Safari, Base UI's own focus guards around it are buttons without a name.
  await expectAccessible(screen.getByRole("dialog"));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("link", { name: "Launch" })).toBeNull());
  expect(item).toHaveFocus();
});

test("in the strip, sub-items also open on hover and leave focus alone", async () => {
  render(<Projects collapsible="icon" />);
  await userEvent.click(trigger());
  await settle();
  // Safari doesn't focus a button that is clicked.
  act(() => trigger().focus());
  await userEvent.hover(slot("menu-button"));
  const launch = await screen.findByRole("link", { name: "Launch" });
  expect(trigger()).toHaveFocus();
  await userEvent.hover(launch);
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(launch).toBeVisible();
  await userEvent.hover(screen.getByRole("textbox", { name: "Note" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Launch" })).toBeNull());
  expect(trigger()).toHaveFocus();
});

test("the shortcut leaves text fields alone, and can be turned off", async () => {
  const { unmount } = render(<Projects />);
  for (const name of ["Search", "Note"]) {
    act(() => screen.getByRole("textbox", { name }).focus());
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(state()).toBe("expanded");
  }
  act(() => trigger().focus());
  await userEvent.keyboard("{Control>}b{/Control}");
  expect(state()).toBe("collapsed");
  unmount();
  document.cookie = "sidebar_state=; path=/; max-age=0";
  render(
    <SidebarProvider shortcut={false}>
      <Sidebar />
      <SidebarTrigger />
    </SidebarProvider>,
  );
  act(() => trigger().focus());
  await userEvent.keyboard("{Control>}b{/Control}");
  expect(state()).toBe("expanded");
});

test("closing the sidebar moves focus out of it, to the trigger", async () => {
  render(<Projects />);
  act(() => screen.getByRole("button", { name: "People" }).focus());
  await userEvent.keyboard("{Control>}b{/Control}");
  await settle();
  expect(trigger()).toHaveFocus();
});

test("closing to a strip moves focus from a sub-item to its parent", async () => {
  render(<Projects collapsible="icon" />);
  act(() => screen.getByRole("link", { name: "Launch" }).focus());
  await userEvent.keyboard("{Control>}b{/Control}");
  await settle();
  expect(slot("menu-button")).toHaveFocus();
});

test("a current link says so, a current button does not, and the app can choose its own value", () => {
  render(
    <Sidebar collapsible="none">
      <SidebarMenuButton isActive render={<a href="#a" />}>
        Page
      </SidebarMenuButton>
      <SidebarMenuButton aria-current="true" isActive render={<a href="#b" />}>
        Part
      </SidebarMenuButton>
      <SidebarMenuButton isActive>View</SidebarMenuButton>
    </Sidebar>,
  );
  expect(screen.getByRole("link", { name: "Page" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Part" })).toHaveAttribute("aria-current", "true");
  expect(screen.getByRole("button", { name: "View" })).not.toHaveAttribute("aria-current");
});

test("a sidebar that never closes takes a style, a look and an edge", () => {
  const { rerender } = render(
    <Sidebar collapsible="none" style={{ "--sidebar-width": "20rem" } as object} />,
  );
  const root = () => document.querySelector<HTMLElement>("[data-slot=sidebar]")!;
  expect(root().getBoundingClientRect().width).toBe(320);
  expect(getComputedStyle(root()).borderInlineEndWidth).toBe("1px");
  rerender(<Sidebar collapsible="none" side="right" />);
  expect(getComputedStyle(root()).borderInlineStartWidth).toBe("1px");
  rerender(<Sidebar collapsible="none" variant="floating" />);
  expect(getComputedStyle(slot("inner")).boxShadow).not.toBe("none");
});

test("on a phone the drawer keeps the name, id and class of the sidebar", async () => {
  await onPhone(async () => {
    render(<Projects className="custom" />);
    await userEvent.click(trigger());
    const drawer = await screen.findByRole("dialog", { name: "Workspace" });
    expect(drawer).toHaveAttribute("id", "workspace");
    expect(drawer).toHaveClass("custom");
    await settle();
    expect(drawer.getBoundingClientRect().width).toBe(288);
  });
});

test.each([
  { dir: "ltr", side: "left", atLeft: true },
  { dir: "ltr", side: "right", atLeft: false },
  { dir: "rtl", side: "left", atLeft: false },
  { dir: "rtl", side: "right", atLeft: true },
] as const)(
  "on a phone, side $side in $dir slides in from the edge it rests on",
  async (options) => {
    const { atLeft, dir, side } = options;
    document.documentElement.dir = dir;
    try {
      await onPhone(async () => {
        render(<Projects side={side} />);
        const lefts: number[] = [];
        let isWatching = true;
        const watch = () => {
          const drawer = document.querySelector("[data-slot=sidebar][data-mobile]");
          if (drawer) lefts.push(drawer.getBoundingClientRect().left);
          if (isWatching) requestAnimationFrame(watch);
        };
        watch();
        await userEvent.click(trigger());
        await screen.findByRole("dialog");
        await settle();
        isWatching = false;
        const { left, right } = screen.getByRole("dialog").getBoundingClientRect();
        expect(atLeft ? left : right).toBeCloseTo(
          atLeft ? 0 : document.documentElement.clientWidth,
          0,
        );
        // It never passes over the page from the other side.
        if (atLeft) expect(Math.max(...lefts)).toBeLessThanOrEqual(left + 1);
        else expect(Math.min(...lefts)).toBeGreaterThanOrEqual(left - 1);
      });
    } finally {
      document.documentElement.removeAttribute("dir");
    }
  },
);

test("a skeleton is the same on the server and in the browser", async () => {
  const container = document.createElement("div");
  const skeletons = (
    <>
      <SidebarMenuSkeleton showIcon />
      <SidebarMenuSkeleton />
    </>
  );
  container.innerHTML = renderToString(skeletons);
  document.body.append(container);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const root = await act(async () => hydrateRoot(container, skeletons));
  try {
    expect(error).not.toHaveBeenCalled();
    expect(boxOf("menu-skeleton").height).toBe(28);
  } finally {
    error.mockRestore();
    act(() => root.unmount());
    container.remove();
  }
});

test.each(["Projects", "Launch"])(
  "badges, actions and sub-items are accessible in light and dark (%s)",
  async (current) => {
    render(<Projects current={current} />);
    await expectAccessible(document.body);
    document.documentElement.classList.add("dark");
    await expectAccessible(document.body);
  },
);

test("the rail draws a line on hover only while the sidebar is closed", async () => {
  render(<App />);
  const line = () => getComputedStyle(slot("rail"), "::after").backgroundColor;
  const hoverRail = () => userEvent.hover(slot("rail"), { position: { x: 12, y: 300 } });
  await hoverRail();
  await settle();
  expect(line()).toBe("rgba(0, 0, 0, 0)");
  expect(getComputedStyle(slot("rail")).cursor).toBe("pointer");
  await userEvent.click(trigger());
  await settle();
  await hoverRail();
  await settle();
  expect(line()).not.toBe("rgba(0, 0, 0, 0)");
});

/** Areas in a strip that stays, beside a panel that closes. */
function Areas({ side = "left", variant }: Pick<AppProps, "side" | "variant">) {
  const strip = (
    <SidebarStrip key="strip" render={<nav aria-label="Areas" />}>
      <SidebarMenu className="px-2">
        <SidebarMenuItem>
          <SidebarMenuButton isActive tooltip="Mail" variant="filled">
            <InboxIcon />
            <span>Mail for the whole team</span>
          </SidebarMenuButton>
          <SidebarMenuDot label="New mail" />
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarStrip>
  );
  const panel = (
    <SidebarPanel key="panel">
      <SidebarHeader className="items-end">
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarContent render={<nav aria-label="Mail" />}>
        <SidebarGroup>
          <SidebarGroupLabel>Folders</SidebarGroupLabel>
          <SidebarGroupAction aria-label="Options">
            <InboxIcon />
          </SidebarGroupAction>
          <SidebarGroupAction aria-label="Add">
            <InboxIcon />
          </SidebarGroupAction>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton isActive render={<a href="#all" />} size="md" variant="raised">
                All mail
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </SidebarPanel>
  );
  const sidebar = (
    <Sidebar collapsible="panel" side={side} variant={variant}>
      {side === "right" ? [panel, strip] : [strip, panel]}
    </Sidebar>
  );
  return (
    <SidebarProvider>
      {side === "left" && sidebar}
      <SidebarInset>
        <SidebarPageTrigger />
      </SidebarInset>
      {side === "right" && sidebar}
    </SidebarProvider>
  );
}

test.each([
  { side: "left", variant: "sidebar" },
  { side: "right", variant: "sidebar" },
  { side: "left", variant: "floating" },
  { side: "right", variant: "inset" },
] as const)(
  "the $variant strip on the $side stays where it is while its panel closes",
  async (props) => {
    render(<Areas {...props} />);
    const mail = () => screen.getByRole("button", { name: "Mail for the whole team" });
    const before = mail().getBoundingClientRect().left;
    const isWithin = () => {
      const [outer, tile] = [boxOf("container"), mail().getBoundingClientRect()];
      expect(tile.left).toBeGreaterThanOrEqual(outer.left);
      expect(tile.right).toBeLessThanOrEqual(outer.right);
    };
    isWithin();
    expect(boxOf("panel").width).toBeGreaterThanOrEqual(WIDTH - 1);
    await userEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
    await settle();
    isWithin();
    expect(Math.abs(mail().getBoundingClientRect().left - before)).toBeLessThanOrEqual(1);
    expect(screen.queryByRole("link", { name: "All mail" })).toBeNull();
  },
);

test("focus goes from the trigger in the panel to the one on the page, and back", async () => {
  render(<Areas />);
  act(() => trigger().focus());
  await userEvent.keyboard("{Enter}");
  await settle();
  expect(document.activeElement).toBe(slot("inset").querySelector("[data-sidebar=trigger]"));
  await userEvent.keyboard("{Enter}");
  await waitFor(() =>
    expect(document.activeElement).toBe(slot("panel").querySelector("[data-sidebar=trigger]")),
  );
});

test("a strip has square tiles, tall ones on a phone, and a dot that says what it means", async () => {
  const { unmount } = render(<Areas />);
  const tile = () =>
    boxOf("strip") && slot("strip").querySelector("button")!.getBoundingClientRect();
  expect(tile()).toMatchObject({ height: 32, width: 32 });
  expect(slot("menu-dot")).toHaveTextContent("New mail");
  unmount();
  await onPhone(async () => {
    render(<Areas />);
    await userEvent.click(trigger());
    await settle();
    // The name in it is hidden, so it must not wrap and make the tile taller.
    expect(tile()).toMatchObject({ height: 44, width: 32 });
    const [panel, strip] = [boxOf("panel"), boxOf("strip")];
    expect(panel.left).toBeCloseTo(strip.right, 0);
    expect(panel.right).toBeLessThanOrEqual(288);
  });
});

test("two group actions sit side by side in the order they are written", () => {
  render(<Areas />);
  const [first, second] = ["Options", "Add"].map((name) =>
    screen.getByRole("button", { name }).getBoundingClientRect(),
  );
  expect(first.right).toBeLessThanOrEqual(second.left);
});

test("medium rows are 36px, and the strip and tiles are accessible in light and dark", async () => {
  render(<Areas />);
  expect(screen.getByRole("link", { name: "All mail" }).getBoundingClientRect().height).toBe(36);
  await expectAccessible(document.body);
  document.documentElement.classList.add("dark");
  await expectAccessible(document.body);
});

test.each(["size-5", "size-6", "size-8"])(
  "a %s tile is centered on the icons below it, open and closed to a strip",
  async (tile) => {
    render(
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarMenu className="px-2">
            <SidebarMenuItem>
              <SidebarMenuButton size="lg">
                <span className={`${tile} shrink-0`} data-testid="tile" />
                <span>Acme</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton>
                <InboxIcon />
                <span>Inbox</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
        <SidebarTrigger />
      </SidebarProvider>,
    );
    const centerOf = (element: Element) => {
      const { left, width } = element.getBoundingClientRect();
      return left + width / 2;
    };
    const icon = screen.getByRole("button", { name: "Inbox" }).querySelector("svg")!;
    const center = centerOf(icon);
    expect(centerOf(screen.getByTestId("tile"))).toBeCloseTo(center, 1);
    const [name, other] = ["Acme", "Inbox"].map(
      (text) => screen.getByText(text).getBoundingClientRect().left,
    );
    if (tile !== "size-8") expect(name).toBeCloseTo(other, 1);
    await userEvent.click(trigger());
    await settle();
    expect(centerOf(screen.getByTestId("tile"))).toBeCloseTo(center, 1);
    expect(centerOf(icon)).toBeCloseTo(center, 1);
  },
);

test("nothing in an open panel is cut off by the edge of the sidebar", () => {
  render(<Areas />);
  const { right } = slot("panel").firstElementChild!.getBoundingClientRect();
  expect(right).toBeLessThanOrEqual(boxOf("container").right);
});

test("the trigger travels in one line between the panel and the page, and can turn back", async () => {
  render(<Areas />);
  const current = () => {
    const isOpen = document.querySelector("[data-slot=sidebar][data-state=expanded]");
    return slot(isOpen ? "panel" : "inset").querySelector<HTMLElement>("[data-sidebar=trigger]")!;
  };
  const onScreen = () => {
    const copy = document.querySelector("[data-slot=sidebar-wrapper] > button[aria-hidden]");
    const button = current();
    expect(getComputedStyle(button.querySelector("svg")!).visibility).toBe(
      copy ? "hidden" : "visible",
    );
    const { left, width } = (copy ?? button).getBoundingClientRect();
    return left + width / 2;
  };
  const record = async (press: () => void) => {
    const path = [onScreen()];
    press();
    const end = performance.now() + 400;
    while (performance.now() < end) {
      path.push(onScreen());
      await new Promise(requestAnimationFrame);
    }
    return path;
  };
  const press = () => act(() => current().click());
  const closing = await record(press);
  expect(closing[1]).toBeCloseTo(closing[0], 0);
  closing.forEach((x, i) => i && expect(x).toBeLessThanOrEqual(closing[i - 1] + 1));
  expect(closing.at(-1)).toBeLessThan(closing[0] - 100);
  const opening = await record(press);
  expect(opening[1]).toBeCloseTo(opening[0], 0);
  opening.forEach((x, i) => i && expect(x).toBeGreaterThanOrEqual(opening[i - 1] - 1));
  expect(opening.at(-1)).toBeCloseTo(closing[0], 0);

  press();
  await new Promise((done) => setTimeout(done, 60));
  const middle = onScreen();
  press();
  expect(Math.abs(onScreen() - middle)).toBeLessThan(40);
  await settle();
  expect(onScreen()).toBeCloseTo(closing[0], 0);
});

test("the trigger's icon says whether the sidebar is open", async () => {
  render(<Areas />);
  const drawn = () =>
    [...screen.getByRole("button", { name: "Toggle Sidebar" }).querySelectorAll("svg")].map(
      (icon) => getComputedStyle(icon).opacity,
    );
  expect(drawn()).toEqual(["0", "1"]);
  await userEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
  await waitFor(() => expect(drawn()).toEqual(["1", "0"]));
});

test.each(["left", "right"] as const)(
  "a panel on the %s has no surface of its own beside an inset page, and rounds with a floating card",
  (side) => {
    const clear = "rgba(0, 0, 0, 0)";
    document.documentElement.style.setProperty("--radius-lg", "12px");
    try {
      const { unmount } = render(<Areas side={side} variant="inset" />);
      expect(getComputedStyle(slot("panel")).backgroundColor).toBe(clear);
      unmount();
      render(<Areas side={side} variant="floating" />);
      const panel = getComputedStyle(slot("panel"));
      expect(panel.backgroundColor).not.toBe(clear);
      const [outer, towardsStrip] =
        side === "left"
          ? [panel.borderTopRightRadius, panel.borderTopLeftRadius]
          : [panel.borderTopLeftRadius, panel.borderTopRightRadius];
      expect(outer).toBe("11px");
      expect(towardsStrip).toBe("0px");
    } finally {
      document.documentElement.style.removeProperty("--radius-lg");
    }
  },
);
