import { Button } from "@compose/ui/components/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@compose/ui/components/input-group";
import { Label } from "@compose/ui/components/label";
import { Textarea } from "@compose/ui/components/textarea";
import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectAccessible, setTheme, THEMES } from "./axe";

const LONG = Array.from({ length: 60 }, (_, line) => `Line ${line + 1}`).join("\n");
/** `--textarea-height-max` on a tall screen. */
const MOST = 240;

const field = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const box = (element: Element) => element.getBoundingClientRect();
const frame = () => field().closest("[data-slot=textarea-control]")!;
const group = () => screen.getByRole("group");

/** The browser's resize handle writes the height it is dragged to on the textarea. */
const drag = (height: number) => (field().style.height = `${height}px`);

/** The textarea ends inside its frame, and holds back text that scrolls. */
function expectScrolls(outer: Element) {
  expect(box(field()).bottom).toBeLessThanOrEqual(box(outer).bottom + 0.5);
  expect(field().scrollHeight).toBeGreaterThan(field().clientHeight);
}

describe("Textarea", () => {
  test("grows with its text", async () => {
    render(<Textarea aria-label="Notes" />);
    const { height } = box(frame());
    await userEvent.fill(field(), "One\nTwo\nThree\nFour\nFive\nSix");
    if (!CSS.supports("field-sizing: content")) return;
    expect(box(frame()).height).toBeGreaterThan(height);
    expect(field().scrollHeight).toBeLessThanOrEqual(field().clientHeight);
  });

  test.each(["sm", "default", "lg"] as const)("stops growing at the limit in %s", (size) => {
    render(<Textarea aria-label="Notes" defaultValue={LONG} size={size} />);
    drag(2000);
    expect(box(frame()).height).toBeCloseTo(MOST, 0);
    expectScrolls(frame());
  });

  test("stops at half of a short screen", async () => {
    await page.viewport(800, 300);
    render(<Textarea aria-label="Notes" defaultValue={LONG} />);
    drag(2000);
    expect(box(frame()).height).toBeCloseTo(150, 0);
    await page.viewport(1024, 768);
  });

  test("takes another limit from its class", () => {
    render(<Textarea aria-label="Notes" className="max-h-32" defaultValue={LONG} />);
    drag(2000);
    expect(box(frame()).height).toBeCloseTo(128, 0);
    expectScrolls(frame());
  });

  test("shares a full container with its neighbours", () => {
    render(
      <div className="flex h-40 flex-col gap-2" data-testid="container">
        <Label htmlFor="notes">Notes</Label>
        <Textarea defaultValue={LONG} id="notes" />
        <Button>Save</Button>
      </div>,
    );
    drag(2000);
    expect(box(screen.getByRole("button")).bottom).toBeLessThanOrEqual(
      box(screen.getByTestId("container")).bottom + 0.5,
    );
    expectScrolls(frame());
  });

  test("keeps its least height in a container that is too small", () => {
    render(
      <div className="flex h-10 flex-col">
        <Textarea aria-label="Notes" defaultValue={LONG} />
      </div>,
    );
    expect(box(frame()).height).toBeCloseTo(72, 0);
  });

  test("keeps the line being typed in view", async () => {
    render(<Textarea aria-label="Notes" />);
    await userEvent.fill(field(), LONG);
    await userEvent.type(field(), "{End}{Enter}Last");
    // Firefox scrolls to the caret in a later frame than the one that adds the text.
    await expect
      .poll(() => field().scrollHeight - field().scrollTop - field().clientHeight)
      .toBeLessThan(12);
  });

  test.each(THEMES)("is accessible while it scrolls in the %s theme", async (theme) => {
    setTheme(theme);
    render(<Textarea aria-label="Notes" defaultValue={LONG} />);
    await expectAccessible();
  });
});

describe("InputGroupTextarea", () => {
  test.each([undefined, "block-end", "block-start"] as const)(
    "stops at the limit of the group with an addon at %s",
    (align) => {
      render(
        <InputGroup>
          <InputGroupTextarea aria-label="Reply" defaultValue={LONG} />
          {align && (
            <InputGroupAddon align={align}>
              <Button size="sm">Send</Button>
            </InputGroupAddon>
          )}
        </InputGroup>,
      );
      expect(box(group()).height).toBeCloseTo(MOST, 0);
      expectScrolls(group());
      const button = screen.queryByRole("button");
      if (!button) return;
      expect(box(button).bottom).toBeLessThanOrEqual(box(group()).bottom);
      expect(box(button).top).toBeGreaterThanOrEqual(box(group()).top);
      const between =
        align === "block-end"
          ? box(button).top - box(field()).bottom
          : box(field()).top - box(button).bottom;
      expect(between).toBeCloseTo(8, 0);
    },
  );

  test("takes another limit from the class of the group", () => {
    render(
      <InputGroup className="max-h-32">
        <InputGroupTextarea aria-label="Reply" defaultValue={LONG} />
      </InputGroup>,
    );
    expect(box(group()).height).toBeCloseTo(128, 0);
    expectScrolls(group());
  });

  test("opens at its least height", () => {
    render(
      <InputGroup>
        <InputGroupTextarea aria-label="Reply" />
      </InputGroup>,
    );
    expect(box(group()).height).toBeCloseTo(84, 0);
  });
});
