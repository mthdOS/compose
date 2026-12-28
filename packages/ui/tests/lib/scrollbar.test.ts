import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { trackScrolling } from "../../src/lib/scrollbar";

describe("trackScrolling", () => {
  let list: HTMLElement;
  let stop: () => void;
  const isShown = () => list.hasAttribute("data-scrolling");
  const fire = (event: Event, target: Element = list) => target.dispatchEvent(event);
  const scroll = (target?: Element) => fire(new Event("scroll"), target);
  const wheel = () => fire(new WheelEvent("wheel", { bubbles: true }));
  const press = (key: string) => fire(new KeyboardEvent("keydown", { bubbles: true, key }));
  /** The list is 100px wide without its scrollbar. */
  const pointer = (type: string, offsetX: number) => {
    const event = new PointerEvent(type, { bubbles: true, pointerType: "mouse" });
    Object.defineProperty(event, "offsetX", { value: offsetX });
    fire(event);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    list = document.createElement("div");
    list.dataset["scrollbar"] = "fade";
    Object.defineProperty(list, "clientWidth", { value: 100 });
    document.body.append(list);
    stop = trackScrolling();
  });
  afterEach(() => {
    stop();
    list.remove();
    vi.useRealTimers();
  });

  test("shows while the wheel scrolls and hides once it rests", () => {
    wheel();
    scroll();
    expect(isShown()).toBe(true);
    vi.advanceTimersByTime(400);
    scroll();
    vi.advanceTimersByTime(400);
    expect(isShown()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(isShown()).toBe(false);
  });

  test("a scroll started by a script stays hidden", () => {
    scroll();
    expect(isShown()).toBe(false);
    press("Enter");
    scroll();
    expect(isShown()).toBe(false);
  });

  test("a key that scrolls shows it", () => {
    press("PageDown");
    scroll();
    expect(isShown()).toBe(true);
  });

  test("stays while the pointer is on the scrollbar", () => {
    pointer("pointermove", 50);
    expect(isShown()).toBe(false);
    pointer("pointermove", 104);
    vi.advanceTimersByTime(5000);
    expect(isShown()).toBe(true);
    pointer("pointermove", 50);
    vi.advanceTimersByTime(1000);
    expect(isShown()).toBe(false);
  });

  test("stays while the scrollbar is held", () => {
    pointer("pointerdown", 104);
    vi.advanceTimersByTime(5000);
    expect(isShown()).toBe(true);
    fire(new PointerEvent("pointerup", { bubbles: true }), document.body);
    vi.advanceTimersByTime(1000);
    expect(isShown()).toBe(false);
  });

  test("holding another scrollbar does not keep it", () => {
    const other = list.cloneNode() as HTMLElement;
    Object.defineProperty(other, "clientWidth", { value: 100 });
    document.body.append(other);
    wheel();
    scroll();
    const press = new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" });
    Object.defineProperty(press, "offsetX", { value: 104 });
    fire(press, other);
    vi.advanceTimersByTime(1000);
    expect(other.hasAttribute("data-scrolling")).toBe(true);
    expect(isShown()).toBe(false);
    other.remove();
  });

  test("leaves other elements alone", () => {
    wheel();
    scroll(document.body);
    expect(document.body.hasAttribute("data-scrolling")).toBe(false);
  });

  test("stopping hides it and ignores later scrolls", () => {
    wheel();
    scroll();
    stop();
    expect(isShown()).toBe(false);
    wheel();
    scroll();
    expect(isShown()).toBe(false);
  });
});
