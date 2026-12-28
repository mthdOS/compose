import { ToastProvider, toastManager } from "@compose/ui/components/toast";
import { render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { expectAccessible, setTheme, settle, THEMES } from "./axe";

const surfaces = () => [...document.querySelectorAll<HTMLElement>("[data-slot=toast-surface]")];
const icon = () => document.querySelector("[data-slot=toast-icon]")!;
const add = (toast: Parameters<typeof toastManager.add>[0]) =>
  act(() => toastManager.add({ timeout: 0, ...toast }));

/** Contrast between a colour and the layers painted under it, bottom layer first. */
function contrast(layers: string[], color: string): number {
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
  const luminance = (colors: string[]) => {
    for (const fill of colors) {
      canvas.fillStyle = fill;
      canvas.fillRect(0, 0, 1, 1);
    }
    const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
  const [light, dark] = [luminance(layers), luminance([...layers, color])].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

describe("toasts", () => {
  beforeEach(() => {
    render(
      <ToastProvider>
        <p>Page</p>
      </ToastProvider>,
    );
  });
  afterEach(() => {
    act(() => toastManager.close());
  });

  test("a new message takes over the toast on screen and swaps its icon", async () => {
    add({ title: "Saving changes", type: "loading" });
    await screen.findByRole("dialog", { name: "Saving changes" });
    const before = icon().innerHTML;
    add({ title: "Changes saved", type: "success" });
    await screen.findByRole("dialog", { name: "Changes saved" });
    expect(surfaces()).toHaveLength(1);
    expect(icon().querySelectorAll("svg")).toHaveLength(1);
    expect(icon().innerHTML).not.toBe(before);
  });

  test("the title morphs word by word, keeping the words both messages share", async () => {
    add({ title: "Draft saved", type: "success" });
    await screen.findByRole("dialog", { name: "Draft saved" });
    await settle();
    add({ title: "Draft published", type: "success" });
    await waitFor(() => {
      const moving = document
        .getAnimations()
        .map((animation) => (animation.effect as KeyframeEffect).target)
        .filter((target) => target?.closest("[data-slot=toast-title]"));
      expect(moving.length).toBeGreaterThan(0);
    });
    await screen.findByRole("dialog", { name: "Draft published" });
  });

  test("the icon's slot closes for a plain message and opens again", async () => {
    add({ title: "Link copied" });
    await screen.findByRole("dialog", { name: "Link copied" });
    await settle();
    expect(icon().getBoundingClientRect().width).toBe(0);
    add({ title: "Changes saved", type: "success" });
    await waitFor(() => expect(icon().getBoundingClientRect().width).toBe(18));
  });

  test("repeating a message bounces it once; a different one does not", async () => {
    const animate = vi.spyOn(Element.prototype, "animate");
    const bounces = () =>
      animate.mock.instances.filter((target) => surfaces().includes(target as HTMLElement)).length;
    add({ title: "Changes saved", type: "success" });
    await screen.findByRole("dialog");
    add({ title: "Link copied" });
    await screen.findByRole("dialog", { name: "Link copied" });
    expect(bounces()).toBe(0);
    add({ title: "Link copied" });
    await waitFor(() => expect(bounces()).toBe(1));
    expect(surfaces()).toHaveLength(1);
    animate.mockRestore();
  });

  test("a message drops the action of the one it replaces", async () => {
    add({ title: "Article hidden", actionProps: { children: "Undo" } });
    await screen.findByRole("button", { name: "Undo" });
    add({ title: "Link copied" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).toBeNull());
  });

  test("toasts with their own ids stack", async () => {
    add({ id: "export", title: "Report exported", type: "success" });
    add({ id: "import", title: "Feeds imported", type: "success" });
    await waitFor(() => expect(surfaces()).toHaveLength(2));
  });

  test("a promise settles its toast in place", async () => {
    let resolve!: (count: number) => void;
    const work = new Promise<number>((done) => (resolve = done));
    const returned = toastManager.promise(work, {
      loading: "Importing feeds",
      success: (count) => `Imported ${count} feeds`,
      error: "Import failed",
    });
    await screen.findByRole("dialog", { name: "Importing feeds" });
    resolve(12);
    await screen.findByRole("dialog", { name: "Imported 12 feeds" });
    expect(await returned).toBe(12);
    expect(surfaces()).toHaveLength(1);
  });

  test("a late promise says nothing once another message is up, or it was dismissed", async () => {
    let reject!: (reason: Error) => void;
    const work = new Promise<void>((_, fail) => (reject = fail));
    const messages = { loading: "Saving", success: "Saved", error: "Save failed" };
    const first = toastManager.promise(work, messages).catch(() => {});
    add({ title: "Link copied" });
    reject(new Error("offline"));
    await first;
    await screen.findByRole("dialog", { name: "Link copied" });

    let resolve!: () => void;
    const second = toastManager.promise(new Promise<void>((done) => (resolve = done)), messages);
    await screen.findByRole("dialog", { name: "Saving" });
    act(() => toastManager.close());
    await waitFor(() => expect(surfaces()).toHaveLength(0));
    resolve();
    await second;
    expect(surfaces()).toHaveLength(0);
  });

  test("hovering holds a toast open, even when its message changes", async () => {
    add({ title: "Saving changes", type: "loading" });
    await userEvent.hover(await screen.findByRole("dialog"));
    add({ title: "Changes saved", type: "success", timeout: 300 });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(surfaces()).toHaveLength(1);
    await userEvent.hover(screen.getByText("Page"));
    await waitFor(() => expect(surfaces()).toHaveLength(0), { timeout: 4000 });
  });

  test.each(THEMES)(
    "every status icon stands out from the surface in the %s theme",
    async (theme) => {
      setTheme(theme);
      for (const type of ["success", "error", "info", "warning"]) {
        add({ title: `Message ${type}`, type });
        await screen.findByRole("dialog", { name: `Message ${type}` });
        await settle();
        const surface = [document.body, surfaces()[0]!].map(
          (element) => getComputedStyle(element).backgroundColor,
        );
        const glyph = getComputedStyle(icon().querySelector("svg")!).color;
        // WCAG 1.4.11 asks 3:1 of icons. axe only measures text.
        expect(contrast(surface, glyph), type).toBeGreaterThan(3);
      }
    },
  );

  test.each(THEMES)("every type meets WCAG AA in the %s theme", async (theme) => {
    setTheme(theme);
    for (const type of ["success", "error", "info", "warning", "loading", undefined]) {
      add({ title: `Message ${type ?? "plain"}`, type, actionProps: { children: "Undo" } });
      await expectAccessible(await screen.findByRole("dialog"));
    }
  });
});
