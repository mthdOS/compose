import { SearchIcon, TrashCanIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@compose/ui/components/menu";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { SPECIMENS } from "../../stageshow/specimens";
import { expectAccessible, setTheme, settle, THEMES } from "./axe";

function show(title: string) {
  const specimen = SPECIMENS.find((item) => item.title === title);
  if (!specimen) throw new Error(`No specimen called ${title}`);
  return render(specimen.body);
}

/** The control that opens each overlay, the overlay's role, and the key that opens it. */
const OVERLAYS = [
  { title: "Dialog", trigger: "button", name: "Open dialog", popup: "dialog", key: "{Enter}" },
  {
    title: "Alert dialog",
    trigger: "button",
    name: "Delete",
    popup: "alertdialog",
    key: "{Enter}",
  },
  { title: "Drawer", trigger: "button", name: "Open drawer", popup: "dialog", key: "{Enter}" },
  { title: "Popover", trigger: "button", name: "Open popover", popup: "dialog", key: "{Enter}" },
  { title: "Menu", trigger: "button", name: "Open menu", popup: "menu", key: "{Enter}" },
  { title: "Select", trigger: "combobox", name: "Option", popup: "listbox", key: "{Enter}" },
  { title: "Combobox", trigger: "combobox", name: "Option", popup: "listbox", key: "{ArrowDown}" },
  { title: "Autocomplete", trigger: "combobox", name: "Option", popup: "listbox", key: "Option" },
];

describe.each(OVERLAYS)("$title", ({ title, trigger, name, popup, key }) => {
  test("opens from the keyboard, takes focus, and gives it back on Escape", async () => {
    show(title);
    const opener = screen.getByRole(trigger, { name });
    opener.focus();
    await userEvent.keyboard(key);
    const overlay = await screen.findByRole(popup);
    // A text field with a list keeps focus and points at the active option instead.
    await waitFor(() =>
      expect(overlay.contains(document.activeElement) || document.activeElement === opener).toBe(
        true,
      ),
    );
    if (!(opener instanceof HTMLInputElement)) {
      await waitFor(() => expect(document.activeElement).not.toBe(opener));
    }

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole(popup)).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  test.each(THEMES)("open in the %s theme meets WCAG AA", async (theme) => {
    setTheme(theme);
    show(title);
    screen.getByRole(trigger, { name }).focus();
    await userEvent.keyboard(key);
    await expectAccessible(await screen.findByRole(popup));
  });
});

test.each(["Dialog", "Alert dialog", "Drawer"])("%s keeps Tab inside while open", async (title) => {
  show(title);
  screen.getByRole("button").focus();
  await userEvent.keyboard("{Enter}");
  const popup = await screen.findByRole(title === "Alert dialog" ? "alertdialog" : "dialog");
  await settle();
  for (let press = 0; press < 5; press++) {
    await userEvent.keyboard("{Tab}");
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
  }
});

test("a dialog is named and described by its title and description", async () => {
  show("Dialog");
  await userEvent.click(screen.getByRole("button", { name: "Open dialog" }));
  const dialog = await screen.findByRole("dialog", { name: "Title" });
  const description = document.getElementById(dialog.getAttribute("aria-describedby") ?? "");
  expect(description?.textContent).toBe("Description");
});

test("menu items follow the arrow keys and typed letters, and a submenu opens to the side", async () => {
  show("Menu");
  screen.getByRole("button", { name: "Open menu" }).focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByRole("menu");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Item 1"));
  await userEvent.keyboard("{ArrowDown}");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Item 2"));
  await userEvent.keyboard("s");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Submenu"));
  await userEvent.keyboard("{ArrowRight}");
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  // The submenu shows before it takes focus, and only closes on a key pressed inside it.
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Item 1"));
  await userEvent.keyboard("{ArrowLeft}");
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(1));
});

test("typed letters find a menu item by its word, not by the icon before it", async () => {
  render(
    <Menu>
      <MenuTrigger render={<Button />}>Open menu</MenuTrigger>
      <MenuPopup>
        <MenuItem>
          <SearchIcon />
          Search
        </MenuItem>
        <MenuItem>
          <TrashCanIcon />
          Delete
        </MenuItem>
      </MenuPopup>
    </Menu>,
  );
  screen.getByRole("button").focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByRole("menu");
  await userEvent.keyboard("d");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Delete"));
});

test("a select picks an option from the keyboard", async () => {
  show("Select");
  const select = screen.getByRole("combobox", { name: "Option" });
  select.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByRole("listbox");
  await settle();
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(select.textContent).toContain("Option 2"));
});

test("a combobox filters as you type and says when nothing matches", async () => {
  show("Combobox");
  const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Option" });
  await userEvent.type(input, "3");
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(input.value).toBe("Option 3"));
  await userEvent.fill(input, "zzz");
  await waitFor(() => expect(screen.getByText("No results")).toBeTruthy());
});

test("a tooltip opens on keyboard focus and closes on Escape", async () => {
  show("Tooltip");
  await userEvent.keyboard("{Shift}");
  screen.getByRole("button", { name: "Star" }).focus();
  await screen.findByText("Label");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByText("Label")).toBeNull());
});
