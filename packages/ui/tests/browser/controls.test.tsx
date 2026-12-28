import { Badge, type BadgeProps } from "@compose/ui/components/badge";
import { Button, type ButtonProps } from "@compose/ui/components/button";
import { Calendar } from "@compose/ui/components/calendar";
import { Field, FieldDescription, FieldError, FieldLabel } from "@compose/ui/components/field";
import { Form } from "@compose/ui/components/form";
import { Input } from "@compose/ui/components/input";
import { OTPField, OTPFieldInput } from "@compose/ui/components/otp-field";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { SPECIMENS } from "../../stageshow/specimens";
import { expectAccessible, setTheme, THEMES } from "./axe";
import { TAB } from "./keys";

function show(title: string) {
  const specimen = SPECIMENS.find((item) => item.title === title);
  if (!specimen) throw new Error(`No specimen called ${title}`);
  return render(specimen.body);
}

const BUTTONS: Record<NonNullable<ButtonProps["variant"]>, true> = {
  default: true,
  destructive: true,
  "destructive-flat": true,
  "destructive-outline": true,
  "destructive-raised": true,
  ghost: true,
  "ghost-muted": true,
  link: true,
  outline: true,
  raised: true,
  secondary: true,
  soft: true,
};
const BADGES: Record<NonNullable<BadgeProps["variant"]>, true> = {
  default: true,
  destructive: true,
  error: true,
  info: true,
  mizu: true,
  outline: true,
  secondary: true,
  success: true,
  warning: true,
};
const keys = <Key extends string>(record: Record<Key, true>) => Object.keys(record) as Key[];

test.each(THEMES)("every button and badge variant is readable in the %s theme", async (theme) => {
  setTheme(theme);
  render(
    <>
      {keys(BUTTONS).map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
      {keys(BADGES).map((variant) => (
        <Badge key={variant} variant={variant}>
          {variant}
        </Badge>
      ))}
    </>,
  );
  await expectAccessible();
});

describe("keyboard", () => {
  test("tabs move with the arrow keys and Enter shows the panel", async () => {
    show("Tabs");
    const [first, second] = screen.getAllByRole("tab");
    first!.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(second);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("tabpanel").textContent).toBe("Panel 2"));
    expect(second!.getAttribute("aria-selected")).toBe("true");
  });

  test("an accordion opens with Enter and ties the panel to its trigger", async () => {
    show("Accordion");
    const trigger = screen.getByRole("button", { name: "Title 2" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("true"));
    expect(document.getElementById(trigger.getAttribute("aria-controls")!)?.textContent).toBe(
      "Content",
    );
  });

  test("a collapsible toggles with Space", async () => {
    show("Collapsible");
    const trigger = screen.getByRole("button", { name: "Toggle" });
    trigger.focus();
    await userEvent.keyboard("{ }");
    await screen.findByText("Content");
    await userEvent.keyboard("{ }");
    await waitFor(() => expect(screen.queryByText("Content")).toBeNull());
  });

  test("radios move and select with the arrow keys", async () => {
    show("Radio group");
    const [first, second] = screen.getAllByRole("radio");
    first!.focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(second!.getAttribute("aria-checked")).toBe("true"));
    expect(document.activeElement).toBe(second);
  });

  test("a toggle group is one tab stop that moves with the arrow keys", async () => {
    show("Toggle group");
    const [first, second] = screen.getAllByRole("button");
    expect([first!.tabIndex, second!.tabIndex]).toEqual([0, -1]);
    first!.focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    expect(document.activeElement).toBe(second);
    await waitFor(() => expect(second!.getAttribute("aria-pressed")).toBe("true"));
  });

  test("a number field steps with the arrows and stops at its limit", async () => {
    show("Number field");
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Quantity" });
    input.focus();
    await userEvent.keyboard("{ArrowUp}");
    await waitFor(() => expect(input.value).toBe("3"));
    await userEvent.keyboard("{End}");
    await waitFor(() => expect(input.value).toBe("10"));
    await userEvent.keyboard("{ArrowUp}");
    expect(input.value).toBe("10");
  });

  test("a slider steps with the arrows and jumps with Home and End", async () => {
    show("Slider");
    const slider = await screen.findByRole<HTMLInputElement>("slider");
    const value = () => slider.getAttribute("aria-valuenow") ?? slider.value;
    slider.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(value()).toBe("41"));
    await userEvent.keyboard("{Home}");
    await waitFor(() => expect(value()).toBe("0"));
    await userEvent.keyboard("{End}");
    await waitFor(() => expect(value()).toBe("100"));
  });

  test("a calendar moves by day and week, changes month, and selects", async () => {
    const onSelect = vi.fn();
    render(<Calendar defaultMonth={new Date(2026, 0, 1)} mode="single" onSelect={onSelect} />);
    screen.getByRole("button", { name: /January 30th/ }).focus();
    const focused = () => document.activeElement?.getAttribute("aria-label");
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(focused()).toMatch(/January 31st/));
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(focused()).toMatch(/February 1st/));
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(focused()).toMatch(/February 8th/));
    await userEvent.keyboard("{Enter}");
    expect(onSelect.mock.calls[0]?.[0]).toEqual(new Date(2026, 1, 8));
  });

  test("a verification code moves on as you type and back as you delete", async () => {
    const onComplete = vi.fn();
    render(
      <Field>
        <FieldLabel>Code</FieldLabel>
        <OTPField length={4} onValueComplete={onComplete}>
          {[1, 2, 3, 4].map((digit) => (
            <OTPFieldInput aria-label={digit === 1 ? undefined : `Digit ${digit}`} key={digit} />
          ))}
        </OTPField>
      </Field>,
    );
    const inputs = screen.getAllByRole<HTMLInputElement>("textbox");
    inputs[0]!.focus();
    await userEvent.keyboard("12");
    await waitFor(() => expect(document.activeElement).toBe(inputs[2]));
    await userEvent.keyboard("{Backspace}");
    await waitFor(() => expect(inputs.map((input) => input.value).join("")).toBe("1"));
    await userEvent.keyboard("234");
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
  });
});

describe("focus", () => {
  // A ring is a box shadow with some spread and some colour; Tailwind leaves empty layers in the list.
  const ringWidth = (element: Element) =>
    Math.max(
      0,
      ...getComputedStyle(element)
        .boxShadow.split(/,(?![^(]*\))/)
        .filter((layer) => !/rgba\(0, 0, 0, 0\)|\/ 0\)/.test(layer))
        .map((layer) => Number(/0px 0px 0px (\d+)px/.exec(layer)?.[1] ?? 0)),
    );

  test("a button shows a ring from the keyboard, not from a click", async () => {
    render(
      <>
        <Input aria-label="Name" />
        <Button>Save</Button>
      </>,
    );
    const button = screen.getByRole("button");
    await userEvent.click(button);
    expect(ringWidth(button)).toBe(0);
    screen.getByRole("textbox").focus();
    await userEvent.keyboard(TAB);
    expect(document.activeElement).toBe(button);
    expect(ringWidth(button)).toBe(2);
  });

  test("a field shows the ring from the keyboard and the wider wash from a click", async () => {
    render(<Input aria-label="Name" />);
    const input = screen.getByRole("textbox");
    const surface = input.closest("[data-slot=input-control]")!;
    await userEvent.click(input);
    expect(ringWidth(surface)).toBe(3);
    input.blur();
    await userEvent.keyboard("{Tab}");
    input.focus();
    expect(ringWidth(surface)).toBe(2);
  });
});

describe("forms", () => {
  function EmailForm() {
    return (
      <Form>
        <Field name="email">
          <FieldLabel>Email</FieldLabel>
          <Input required type="email" />
          <FieldDescription>We only write about your account.</FieldDescription>
          <FieldError match="valueMissing">Enter your email address.</FieldError>
        </Field>
        <Button type="submit">Send</Button>
      </Form>
    );
  }

  test.each(THEMES)("a failed submit names the problem and focuses it (%s)", async (theme) => {
    setTheme(theme);
    render(<EmailForm />);
    const input = screen.getByRole("textbox", { name: "Email" });
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    const error = await screen.findByText("Enter your email address.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(error.id);
    expect(document.activeElement).toBe(input);
    await expectAccessible();
  });
});
