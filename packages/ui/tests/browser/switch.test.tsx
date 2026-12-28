import { Card } from "@compose/ui/components/card";
import { Item } from "@compose/ui/components/item";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "@compose/ui/components/menu";
import { SwitchReact } from "@compose/ui/components/switch";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { cdp, server } from "vitest/browser";
import { setTheme, settle, THEMES } from "./axe";

const FLAVOURS = ["base", "pages", "studio"] as const;

afterEach(() => {
  // Unmount first: a mounted switch would fade between the two sets of colours.
  cleanup();
  document.documentElement.removeAttribute("data-flavour");
});

/** The element's fill as it shows on screen, over everything behind it, as red, green and blue from 0 to 255. */
function fillOf(element: Element): number[] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const layers: string[] = [];
  for (let layer: Element | null = element; layer; layer = layer.parentElement) {
    layers.push(getComputedStyle(layer).backgroundColor);
  }
  for (const layer of layers.reverse()) {
    context.fillStyle = layer;
    context.fillRect(0, 0, 1, 1);
  }
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

function luminance(rgb: number[]): number {
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast between a switch's thumb and the track it sits on. */
function thumbContrast(track: Element): number {
  const [light, dark] = [track, track.firstElementChild!]
    .map((part) => luminance(fillOf(part)))
    .sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const PAIRS = THEMES.flatMap((theme) => FLAVOURS.map((flavour) => ({ theme, flavour })));

// WCAG 1.4.11 asks for 3:1. The thumb is what shows the state, since an off track is a faint tint.
describe.each(PAIRS)("in the $theme theme of $flavour", ({ theme, flavour }) => {
  test("a switch's thumb shows on its track, on and off", async () => {
    setTheme(theme);
    document.documentElement.setAttribute("data-flavour", flavour);
    render(
      <>
        <SwitchReact aria-label="Off, on the page" />
        <SwitchReact aria-label="On, on the page" defaultChecked />
        <Card>
          <SwitchReact aria-label="Off, on a card" />
          <SwitchReact aria-label="On, on a card" defaultChecked />
        </Card>
        <Item selected>
          <SwitchReact aria-label="Off, on a selected row" />
          <SwitchReact aria-label="On, on a selected row" defaultChecked />
        </Item>
      </>,
    );
    await settle();
    for (const control of screen.getAllByRole("switch")) {
      expect(thumbContrast(control), control.getAttribute("aria-label")!).toBeGreaterThan(3);
    }
  });

  test("so does the thumb of a switch in a menu", async () => {
    setTheme(theme);
    document.documentElement.setAttribute("data-flavour", flavour);
    render(
      <Menu defaultOpen>
        <MenuTrigger>View</MenuTrigger>
        <MenuPopup>
          <MenuCheckboxItem variant="switch">Off</MenuCheckboxItem>
          <MenuCheckboxItem defaultChecked variant="switch">
            On
          </MenuCheckboxItem>
        </MenuPopup>
      </Menu>,
    );
    const items = await screen.findAllByRole("menuitemcheckbox");
    for (const item of items) {
      const track = item.lastElementChild!;
      await settle();
      expect(thumbContrast(track), `${item.textContent}, at rest`).toBeGreaterThan(3);
      // Not hover: a pointer that a test before left here would not move, and so would highlight nothing.
      act(() => item.focus());
      await waitFor(() => expect(item.hasAttribute("data-highlighted")).toBe(true));
      await settle();
      expect(thumbContrast(track), `${item.textContent}, highlighted`).toBeGreaterThan(3);
    }
  });
});

// Only Chromium can turn forced colours on from a test.
test.runIf(server.browser === "chromium")("forced colours keep every thumb visible", async () => {
  const session = cdp() as { send(method: string, params: object): Promise<unknown> };
  const force = (value: string) =>
    session.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value }] });
  await force("active");
  try {
    render(
      <>
        <SwitchReact aria-label="Off" />
        <SwitchReact aria-label="On" defaultChecked />
        <Menu defaultOpen>
          <MenuTrigger>View</MenuTrigger>
          <MenuPopup>
            <MenuCheckboxItem variant="switch">Off, in a menu</MenuCheckboxItem>
            <MenuCheckboxItem defaultChecked variant="switch">
              On, in a menu
            </MenuCheckboxItem>
          </MenuPopup>
        </Menu>
      </>,
    );
    await screen.findByRole("menu");
    await settle();
    const tracks = document.querySelectorAll('[data-slot="switch"], [data-slot="menu-switch"]');
    expect(tracks).toHaveLength(4);
    for (const track of tracks) expect(thumbContrast(track)).toBeGreaterThan(3);
  } finally {
    await force("none");
  }
});
