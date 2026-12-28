import { Button } from "@compose/ui/components/button";
import { Checkbox } from "@compose/ui/components/checkbox";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxPrimitive,
} from "@compose/ui/components/combobox";
import {
  Command,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogPrimitive,
  CommandDialogTrigger,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSearch,
  CommandShortcut,
} from "@compose/ui/components/command";
import {
  ContextMenu,
  ContextMenuPopup,
  ContextMenuTrigger,
} from "@compose/ui/components/context-menu";
import { Favicon } from "@compose/ui/components/favicon";
import { Fieldset, FieldsetLegend } from "@compose/ui/components/fieldset";
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@compose/ui/components/frame";
import { Group, GroupSeparator } from "@compose/ui/components/group";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@compose/ui/components/input-group";
import { Label } from "@compose/ui/components/label";
import { MenuItem } from "@compose/ui/components/menu";
import {
  PreviewCard,
  PreviewCardPopup,
  PreviewCardTrigger,
} from "@compose/ui/components/preview-card";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { expectAccessible, setTheme, THEMES } from "./axe";
import { TAB } from "./keys";

const TAGS = ["Design", "Engineering", "Research"];

function TagPicker() {
  return (
    <Combobox defaultValue={["Design"]} items={TAGS} multiple>
      <ComboboxChips>
        <ComboboxPrimitive.Value>
          {(tags: string[]) => (
            <>
              {tags.map((tag) => (
                <ComboboxChip aria-label={tag} key={tag}>
                  {tag}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Tags" />
            </>
          )}
        </ComboboxPrimitive.Value>
      </ComboboxChips>
      <ComboboxPopup>
        <ComboboxList>
          {(tag: string) => (
            <ComboboxItem key={tag} value={tag}>
              {tag}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}

const RESTING: Record<string, ReactElement> = {
  Chips: <TagPicker />,
  Favicon: <Favicon title="Example" />,
  Fieldset: (
    <Fieldset>
      <FieldsetLegend>Notify me about</FieldsetLegend>
      <Label>
        <Checkbox /> Replies
      </Label>
    </Fieldset>
  ),
  Frame: (
    <Frame>
      <FrameHeader>
        <FrameTitle>Usage</FrameTitle>
        <FrameDescription>This month</FrameDescription>
      </FrameHeader>
      <FramePanel>12 of 50 exports</FramePanel>
    </Frame>
  ),
  Group: (
    <Group aria-label="Zoom">
      <Button variant="raised">Out</Button>
      <GroupSeparator />
      <Button variant="raised">In</Button>
    </Group>
  ),
  "Input group": (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>https://</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput aria-label="Website" placeholder="example.com" />
    </InputGroup>
  ),
};

describe.each(THEMES)("%s theme", (theme) => {
  test.each(Object.keys(RESTING))("%s meets WCAG AA", async (name) => {
    setTheme(theme);
    const { container } = render(RESTING[name]);
    await expectAccessible(container);
  });

  test("the text in an input group meets WCAG AA on a hovered and a focused field", async () => {
    setTheme(theme);
    const { container } = render(RESTING["Input group"]);
    await userEvent.hover(screen.getByText("https://"));
    await expectAccessible(container);
    await userEvent.click(screen.getByLabelText("Website"));
    await expectAccessible(container);
  });
});

describe("command palette", () => {
  function Palette({ onSelect }: { onSelect?: (value: string) => void }) {
    return (
      <CommandDialog>
        <CommandDialogTrigger render={<Button />}>Search</CommandDialogTrigger>
        <CommandDialogPopup>
          <CommandDialogPrimitive.Title className="sr-only">Search</CommandDialogPrimitive.Title>
          <Command label="Search" size="compact">
            <CommandSearch placeholder="Search" />
            <CommandList>
              <CommandEmpty>Nothing matches.</CommandEmpty>
              <CommandGroup heading="Go to">
                <CommandItem onSelect={onSelect}>
                  Inbox <CommandShortcut>⌘I</CommandShortcut>
                </CommandItem>
                <CommandItem onSelect={onSelect}>Settings</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </CommandDialogPopup>
      </CommandDialog>
    );
  }

  test("focuses the search, filters, and runs the match with Enter", async () => {
    const onSelect = vi.fn();
    render(<Palette onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    const input = await screen.findByRole("combobox");
    await waitFor(() => expect(document.activeElement).toBe(input));
    await userEvent.keyboard("sett");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("Settings");
    await userEvent.keyboard("zzz");
    await screen.findByText("Nothing matches.");
  });

  test.each(THEMES)("open in the %s theme meets WCAG AA", async (theme) => {
    setTheme(theme);
    render(<Palette />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await expectAccessible(await screen.findByRole("dialog"));
  });
});

test("a chip is removed with its button and with Backspace", async () => {
  render(<TagPicker />);
  const chips = () => document.querySelectorAll("[data-slot=combobox-chip]").length;
  await userEvent.click(screen.getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(chips()).toBe(0));
  const input = screen.getByRole("combobox", { name: "Tags" });
  await userEvent.type(input, "Res");
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(chips()).toBe(1));
  await userEvent.keyboard("{Backspace}");
  await waitFor(() => expect(chips()).toBe(0));
});

test("a context menu opens on right click and closes on Escape", async () => {
  render(
    <ContextMenu>
      <ContextMenuTrigger>Photo</ContextMenuTrigger>
      <ContextMenuPopup>
        <MenuItem>Copy</MenuItem>
      </ContextMenuPopup>
    </ContextMenu>,
  );
  await userEvent.click(screen.getByText("Photo"), { button: "right" });
  await expectAccessible(await screen.findByRole("menu"));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});

test("a preview card opens when its link takes keyboard focus", async () => {
  render(
    <>
      <input aria-label="Before" />
      <PreviewCard>
        <PreviewCardTrigger href="#profile">Profile</PreviewCardTrigger>
        <PreviewCardPopup>Joined in 2024</PreviewCardPopup>
      </PreviewCard>
    </>,
  );
  screen.getByRole("textbox").focus();
  await userEvent.keyboard(TAB);
  expect(document.activeElement).toBe(screen.getByRole("link", { name: "Profile" }));
  // It waits 600ms before it opens.
  await screen.findByText("Joined in 2024", {}, { timeout: 3000 });
});
