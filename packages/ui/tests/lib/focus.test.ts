import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { trackPointerFocus } from "../../src/lib/focus";

const root = document.documentElement;
const press = (key: string) =>
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
const click = () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));

describe("trackPointerFocus", () => {
  let stop: () => void;
  beforeEach(() => {
    stop = trackPointerFocus();
  });
  afterEach(() => stop());

  test("a pointer press marks the page and typing keeps the mark", () => {
    expect(root.hasAttribute("data-pointer-focus")).toBe(false);
    click();
    press("a");
    expect(root.hasAttribute("data-pointer-focus")).toBe(true);
  });

  test.each(["Tab", "Escape", "ArrowDown"])("%s clears the mark", (key) => {
    click();
    press(key);
    expect(root.hasAttribute("data-pointer-focus")).toBe(false);
  });

  test("stopping clears the mark and ignores later presses", () => {
    click();
    stop();
    expect(root.hasAttribute("data-pointer-focus")).toBe(false);
    click();
    expect(root.hasAttribute("data-pointer-focus")).toBe(false);
  });
});
