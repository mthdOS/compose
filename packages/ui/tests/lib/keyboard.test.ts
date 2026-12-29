import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { trackKeyboard } from "../../src/lib/keyboard";

const root = document.documentElement;
const lengths = () => [
  root.style.getPropertyValue("--keyboard-top"),
  root.style.getPropertyValue("--keyboard-inset"),
];

let viewport: EventTarget & { height: number; offsetTop: number; scale: number };
let stops: (() => void)[] = [];

function start() {
  const stop = trackKeyboard();
  stops.push(stop);
  return stop;
}

function show(
  change: Partial<{ height: number; offsetTop: number; scale: number }>,
  event = "resize",
) {
  Object.assign(viewport, change);
  viewport.dispatchEvent(new Event(event));
}

beforeEach(() => {
  viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0, scale: 1 });
  vi.stubGlobal("innerHeight", 700);
  vi.stubGlobal("visualViewport", viewport);
});

afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

test("the lengths hold what the keyboard covers, and go when it closes", () => {
  start();
  expect(lengths()).toEqual(["", ""]);
  show({ height: 380 });
  expect(lengths()).toEqual(["0px", "320px"]);
  show({ height: 700 });
  expect(lengths()).toEqual(["", ""]);
});

test("a page moved up for the focused field leaves less covered at the bottom", () => {
  start();
  show({ height: 380 });
  show({ offsetTop: 40 }, "scroll");
  expect(lengths()).toEqual(["40px", "280px"]);
});

test("a toolbar or a zoomed page is not a keyboard", () => {
  start();
  show({ height: 650 });
  expect(lengths()).toEqual(["", ""]);
  show({ height: 350, scale: 2 });
  expect(lengths()).toEqual(["", ""]);
});

test("the focused field is brought back into view", () => {
  const field = document.body.appendChild(document.createElement("input"));
  field.scrollIntoView = vi.fn();
  field.focus();
  start();
  show({ height: 380 });
  expect(field.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
});

test("a toolbar that comes or goes does not scroll the page", () => {
  const field = document.body.appendChild(document.createElement("input"));
  field.scrollIntoView = vi.fn();
  field.focus();
  start();
  show({ height: 650 });
  expect(field.scrollIntoView).not.toHaveBeenCalled();
});

test("the lengths stay until the last caller stops", () => {
  const first = start();
  const second = start();
  show({ height: 380 });
  first();
  expect(lengths()).toEqual(["0px", "320px"]);
  second();
  stops = [];
  expect(lengths()).toEqual(["", ""]);
});

test("a browser without a visual viewport is left alone", () => {
  vi.stubGlobal("visualViewport", null);
  start();
  expect(lengths()).toEqual(["", ""]);
});
