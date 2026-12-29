import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@compose/ui/components/sidebar";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server.browser";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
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
    expect(document.getAnimations()).toEqual([]);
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
    await userEvent.click(trigger());
    watch();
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
