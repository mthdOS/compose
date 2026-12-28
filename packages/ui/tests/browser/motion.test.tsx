import { afterEach, expect, test } from "vitest";
import { cdp, server } from "vitest/browser";

const root = document.documentElement;
const FLAVOURS = ["base", "pages", "studio"];
const DURATIONS = [
  "--duration-control",
  "--duration-overlay",
  "--duration-drawer-settle",
  "--duration-layer-exit",
];

afterEach(() => {
  root.removeAttribute("data-flavour");
  root.removeAttribute("data-motion");
  document.body.replaceChildren();
});

/** Each duration that is not zero, with the element it was read from. Empty when nothing would move. */
function moving(elements: Record<string, Element>): string[] {
  return Object.entries(elements).flatMap(([name, element]) =>
    DURATIONS.map((token) => ({
      token,
      value: getComputedStyle(element).getPropertyValue(token).trim(),
    }))
      .filter(({ value }) => Number.parseFloat(value) !== 0)
      .map(({ token, value }) => `${name} ${token}: ${value}`),
  );
}

/** An element of every flavour inside `parent`. A flavour sets the durations again on its own element. */
function nest(parent: Element): Record<string, Element> {
  return Object.fromEntries(
    FLAVOURS.map((flavour) => {
      const element = document.createElement("div");
      element.setAttribute("data-flavour", flavour);
      parent.append(element);
      return [`${flavour} inside`, element];
    }),
  );
}

test.each(FLAVOURS)("still motion is instant in %s, and in a flavour inside it", (flavour) => {
  root.setAttribute("data-flavour", flavour);
  expect(moving({ root })).not.toEqual([]);
  root.setAttribute("data-motion", "still");
  expect(moving({ root, ...nest(document.body) })).toEqual([]);
});

// Only Chromium can turn reduced motion on from a test.
test.runIf(server.browser === "chromium").each(FLAVOURS)(
  "reduced motion is instant in %s, and in a flavour inside it",
  async (flavour) => {
    const session = cdp() as { send(method: string, params: object): Promise<unknown> };
    const reduce = (value: string) =>
      session.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value }],
      });
    root.setAttribute("data-flavour", flavour);
    await reduce("reduce");
    try {
      expect(moving({ root, ...nest(document.body) })).toEqual([]);
    } finally {
      await reduce("");
    }
  },
);
