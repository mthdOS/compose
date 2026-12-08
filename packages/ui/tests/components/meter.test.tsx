// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, test } from "vitest";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterReact,
  MeterTrack,
  MeterValue,
} from "@compose/ui/components/meter";
import { indicatorClass, rootClass, trackClass } from "@compose/ui/effect/meter";

type MeterComponent = (props: React.ComponentProps<typeof MeterReact>) => React.ReactElement;

// The same behaviour runs against the Base UI bar and the adapter's Effect path; each case also
// checks that the implementation under test is the one that rendered.
const implementations: ReadonlyArray<{
  readonly name: string;
  readonly Component: MeterComponent;
  readonly element: "present" | "absent";
}> = [
  { name: "Base UI (MeterReact)", Component: MeterReact, element: "absent" },
  { name: "Effect UI (Meter adapter)", Component: Meter, element: "present" },
];

describe.each(implementations)("Meter contract: $name", ({ Component, element }) => {
  async function setup(ui: React.ReactElement) {
    const view = render(ui);
    const bar = await screen.findByRole("meter");
    expect(view.container.querySelector("compose-meter") === null).toBe(element === "absent");
    return { ...view, bar };
  }

  test("root, track and indicator classes match the Effect component's", async () => {
    const { container, bar } = await setup(
      <Component aria-label="Usage" className="w-40" value={40} />,
    );
    expect(bar.getAttribute("class")).toBe(rootClass("w-40"));
    expect(container.querySelector('[data-slot="meter-track"]')?.getAttribute("class")).toBe(
      trackClass(),
    );
    expect(container.querySelector('[data-slot="meter-indicator"]')?.getAttribute("class")).toBe(
      indicatorClass(),
    );
  });

  test("reports value, min and max, and is named by aria-label", async () => {
    const { bar } = await setup(<Component aria-label="Usage" max={10} min={0} value={5} />);
    expect(bar.getAttribute("aria-valuenow")).toBe("5");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("10");
    expect(screen.getByRole("meter", { name: "Usage" })).toBe(bar);
  });

  test("follows a changed value", async () => {
    const { rerender, bar } = await setup(<Component aria-label="Usage" value={10} />);
    rerender(<Component aria-label="Usage" value={70} />);
    await waitFor(() => expect(bar.getAttribute("aria-valuenow")).toBe("70"));
  });
});

describe("Meter adapter routing", () => {
  test("composed children keep the Base UI implementation", async () => {
    const { container } = render(
      <Meter value={20}>
        <MeterLabel>Usage</MeterLabel>
        <MeterValue />
        <MeterTrack>
          <MeterIndicator />
        </MeterTrack>
      </Meter>,
    );
    await screen.findByRole("meter", { name: "Usage" });
    expect(container.querySelector("compose-meter")).toBeNull();
  });

  test("a render prop keeps the Base UI implementation", async () => {
    const { container } = render(<Meter aria-label="Usage" render={<section />} value={20} />);
    await screen.findByRole("meter");
    expect(container.querySelector("section")).not.toBeNull();
    expect(container.querySelector("compose-meter")).toBeNull();
  });

  test("a prop the element cannot carry keeps the Base UI implementation", async () => {
    const { container } = render(<Meter aria-label="Usage" data-testid="bar" value={20} />);
    expect(await screen.findByTestId("bar")).toBeTruthy();
    expect(container.querySelector("compose-meter")).toBeNull();
  });

  test("server render emits the Base UI bar, not an empty custom element", () => {
    const html = renderToString(<Meter aria-label="Usage" value={20} />);
    expect(html).toContain('role="meter"');
    expect(html).not.toContain("<compose-meter");
  });
});
