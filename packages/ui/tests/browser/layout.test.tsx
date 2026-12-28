import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@compose/ui/components/command";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@compose/ui/components/tabs";
import { act, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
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
