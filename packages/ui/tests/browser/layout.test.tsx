import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@compose/ui/components/command";
import { Button } from "@compose/ui/components/button";
import { Card } from "@compose/ui/components/card";
import { Checkbox } from "@compose/ui/components/checkbox";
import { Dialog, DialogHeader, DialogPopup, DialogTitle } from "@compose/ui/components/dialog";
import { Drawer, DrawerHeader, DrawerPopup, DrawerTitle } from "@compose/ui/components/drawer";
import { Item, ItemActions, ItemContent, ItemTarget, ItemTitle } from "@compose/ui/components/item";
import { Label } from "@compose/ui/components/label";
import { Radio, RadioGroup } from "@compose/ui/components/radio-group";
import { SidebarGroupLabel } from "@compose/ui/components/sidebar";
import { Switch } from "@compose/ui/components/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@compose/ui/components/tabs";
import { act, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";
import { renderToString } from "react-dom/server.browser";
import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";

/** Every height `element` has at a frame while `action` runs and for a moment after. */
async function heightsDuring(element: Element, action: () => Promise<unknown>): Promise<number[]> {
  const heights = new Set<number>();
  let isWatching = true;
  const watch = () => {
    heights.add(Math.round(element.getBoundingClientRect().height));
    if (isWatching) requestAnimationFrame(watch);
  };
  watch();
  await action();
  await new Promise((resolve) => setTimeout(resolve, 200));
  isWatching = false;
  return [...heights];
}

test("switching tabs never stacks the closing panel on the opening one", async () => {
  render(
    <Tabs data-testid="tabs" defaultValue="one">
      <TabsList>
        <TabsTab value="one">One</TabsTab>
        <TabsTab value="two">Two</TabsTab>
      </TabsList>
      <TabsPanel value="one">First panel</TabsPanel>
      <TabsPanel value="two">Second panel</TabsPanel>
    </Tabs>,
  );
  const heights = await heightsDuring(screen.getByTestId("tabs"), async () => {
    await userEvent.click(screen.getByRole("tab", { name: "Two" }));
    await userEvent.click(screen.getByRole("tab", { name: "One" }));
  });
  expect(heights).toHaveLength(1);
  expect(screen.getByText("First panel")).toBeVisible();
});

test("a server-rendered command list does not say it is empty before it can count", async () => {
  const list = (
    <Command label="Pages">
      <CommandInput />
      <CommandList>
        <CommandEmpty>No page matches.</CommandEmpty>
        <CommandItem>Button</CommandItem>
        <CommandItem>Card</CommandItem>
      </CommandList>
    </Command>
  );
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(list);
  expect(container.textContent).toContain("Button");
  expect(container.textContent).not.toContain("No page matches.");

  const listbox = container.querySelector("[cmdk-list]");
  if (!listbox) throw new Error("No list");
  let root: ReturnType<typeof hydrateRoot> | undefined;
  const heights = await heightsDuring(listbox, () =>
    act(async () => {
      root = hydrateRoot(container, list);
    }),
  );
  expect(heights).toHaveLength(1);

  await userEvent.fill(screen.getByRole("combobox"), "zzz");
  await waitFor(() => expect(container.textContent).toContain("No page matches."));
  act(() => root?.unmount());
  container.remove();
});

const LONG = "Email me a receipt for every order, including the ones other people place for me";

/** Each line of text in `element`, from the top. */
function linesOf(element: Element): DOMRect[] {
  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const lines: DOMRect[] = [];
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    for (const rect of range.getClientRects()) {
      const isNew = lines.every((line) => Math.abs(line.top - rect.top) > 4);
      if (rect.width > 1 && isNew) lines.push(rect);
    }
  }
  return lines.sort((a, b) => a.top - b.top);
}

const middle = ({ top, bottom }: DOMRect) => (top + bottom) / 2;

test.each([
  ["checkbox", <Checkbox key="checkbox" />],
  [
    "radio",
    <RadioGroup key="radio">
      <Radio value="one" />
    </RadioGroup>,
  ],
  ["switch", <Switch key="switch" />],
])("a %s lines up with the first line of its label", (role, control) => {
  render(
    <Label className="w-60" data-testid="label">
      {control} {LONG}
    </Label>,
  );
  const lines = linesOf(screen.getByTestId("label"));
  expect(lines.length).toBeGreaterThan(1);
  const box = screen.getByRole(role).getBoundingClientRect();
  expect(Math.abs(middle(box) - middle(lines[0]))).toBeLessThanOrEqual(1);
});

test.each([
  [
    "dialog",
    <Dialog key="dialog" open>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{LONG}</DialogTitle>
        </DialogHeader>
      </DialogPopup>
    </Dialog>,
  ],
  [
    "drawer",
    <Drawer key="drawer" open position="right">
      <DrawerPopup showCloseButton>
        <DrawerHeader>
          <DrawerTitle>{LONG}</DrawerTitle>
        </DrawerHeader>
      </DrawerPopup>
    </Drawer>,
  ],
])("a long %s title stays level with the close button and clear of it", async (_, popup) => {
  render(popup);
  const lines = linesOf(await screen.findByRole("heading"));
  const close = screen.getByRole("button", { name: "Close" }).getBoundingClientRect();
  expect(lines.length).toBeGreaterThan(1);
  expect(Math.abs(middle(close) - middle(lines[0]))).toBeLessThanOrEqual(2);
  for (const line of lines) expect(line.right).toBeLessThanOrEqual(close.left);
});

test("a long item title stops before the actions", () => {
  render(
    <Item className="w-80">
      <ItemContent>
        <ItemTarget render={<button type="button" />}>
          <ItemTitle>{LONG}</ItemTitle>
        </ItemTarget>
      </ItemContent>
      <ItemActions data-testid="actions">
        <button type="button">Delete</button>
      </ItemActions>
    </Item>,
  );
  const title = screen.getByText(LONG).getBoundingClientRect();
  expect(title.right).toBeLessThanOrEqual(
    screen.getByTestId("actions").getBoundingClientRect().left,
  );
});

test("a sidebar group label grows to fit its lines", () => {
  render(
    <SidebarGroupLabel className="w-40" data-testid="group">
      {LONG}
    </SidebarGroupLabel>,
  );
  const group = screen.getByTestId("group");
  const lines = linesOf(group);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.at(-1)?.bottom).toBeLessThanOrEqual(group.getBoundingClientRect().bottom);
});

test("a secondary button and a card have different fills", () => {
  render(
    <Card data-testid="card">
      <Button variant="secondary">Add seats</Button>
    </Card>,
  );
  const fillOf = (element: Element) => getComputedStyle(element).backgroundColor;
  expect(fillOf(screen.getByRole("button"))).not.toBe(fillOf(screen.getByTestId("card")));
});

test("the paper grain is a layer on the page only while it is on", () => {
  const grain = () => getComputedStyle(document.body, "::after").display;
  expect(grain()).toBe("none");
  document.documentElement.style.setProperty("--grain", "0.5");
  expect(grain()).toBe("block");
  document.documentElement.style.removeProperty("--grain");
  expect(grain()).toBe("none");
});

test.each(["pill", "segmented", "underline"] as const)(
  "%s tabs grow with their size",
  (variant) => {
    const heights = (["sm", "default", "lg"] as const).map((size) => {
      const { container, unmount } = render(
        <Tabs defaultValue="files">
          <TabsList size={size} variant={variant}>
            <TabsTab value="files">Files</TabsTab>
          </TabsList>
        </Tabs>,
      );
      const { height } = container.querySelector('[role="tab"]')!.getBoundingClientRect();
      unmount();
      return height;
    });
    const [small, medium, large] = heights as [number, number, number];
    expect(medium).toBeGreaterThan(small);
    expect(large).toBeGreaterThan(medium);
  },
);

test.each(["default", "outline"] as const)("a vertical %s toggle group is a column", (variant) => {
  render(
    <ToggleGroup aria-label="Align" orientation="vertical" variant={variant}>
      <ToggleGroupItem value="top">Top</ToggleGroupItem>
      <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
    </ToggleGroup>,
  );
  const [first, second] = screen.getAllByRole("button").map((item) => item.getBoundingClientRect());
  expect(second!.top).toBeGreaterThanOrEqual(first!.bottom);
  expect(second!.left).toBe(first!.left);
});
