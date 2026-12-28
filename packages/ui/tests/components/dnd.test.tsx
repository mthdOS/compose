// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { Dnd, DndHandle, DndItem, type DndLayout, type DndProps } from "@compose/ui/components/dnd";

const LAYOUT: DndLayout = [
  { id: "a", x: 0, y: 0, w: 1, h: 1 },
  { id: "b", x: 1, y: 0, w: 1, h: 1 },
  { id: "pin", x: 2, y: 0, w: 1, h: 1, fixed: true },
];

function grid(props: DndProps = {}) {
  return (
    <Dnd aria-label="Cards" columns={3} defaultLayout={LAYOUT} {...props}>
      {LAYOUT.map(({ id }) => (
        <DndItem id={id} key={id} label={id.toUpperCase()}>
          <DndHandle />
        </DndItem>
      ))}
    </Dnd>
  );
}

const pickUp = (name: string) => {
  const handle = screen.getByRole("button", { name });
  handle.focus();
  fireEvent.click(handle, { detail: 0 });
  return handle;
};

describe("Dnd", () => {
  test("is a labelled list whose items say how to move and resize them", () => {
    render(grid());
    expect(screen.getByRole("list", { name: "Cards" }).children).toHaveLength(3);
    const handle = screen.getByRole("button", { name: "Move A" });
    expect(
      document.getElementById(handle.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toContain("arrow keys");
    expect(screen.getByRole("button", { name: "Resize A" })).toBeTruthy();
  });

  test("a fixed item has no handles", () => {
    render(grid());
    expect(screen.queryByRole("button", { name: /PIN/ })).toBeNull();
  });

  test("an item can turn off what the grid allows", () => {
    render(
      <Dnd aria-label="Cards" columns={3} defaultLayout={LAYOUT}>
        <DndItem drag="none" id="a" label="A" resize="none">
          <DndHandle />
        </DndItem>
        <DndItem id="b" label="B">
          <DndHandle />
        </DndItem>
      </Dnd>,
    );
    expect(screen.queryByRole("button", { name: /A$/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: /B$/ })).toHaveLength(2);
  });

  test("a controlled grid draws the layout it is given", () => {
    const onLayoutChange = vi.fn();
    const { rerender } = render(grid({ layout: LAYOUT, onLayoutChange }));
    const handle = pickUp("Move A");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    fireEvent.click(handle, { detail: 0 });
    const next = onLayoutChange.mock.calls[0]?.[0] as DndLayout;
    expect(next[0]).toMatchObject({ id: "a", x: 1, y: 0 });
    const item = handle.closest<HTMLElement>("[data-slot=dnd-item]");
    expect(item?.style.gridColumn).toBe("1 / span 1");
    rerender(grid({ layout: next, onLayoutChange }));
    expect(item?.style.gridColumn).toBe("2 / span 1");
  });

  test("a new number of columns puts an item held by the keyboard back in its own cell", () => {
    const onLayoutChange = vi.fn();
    const { rerender } = render(grid({ onLayoutChange }));
    const handle = pickUp("Move A");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    rerender(grid({ columns: 1, onLayoutChange }));
    fireEvent.click(handle, { detail: 0 });
    expect(onLayoutChange).not.toHaveBeenCalled();

    fireEvent.click(handle, { detail: 0 });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    fireEvent.click(handle, { detail: 0 });
    const moved = onLayoutChange.mock.lastCall?.[0] as DndLayout;
    expect(moved.map(({ id, x }) => `${id}:${x}`)).toEqual(["a:0", "b:0", "pin:0"]);
  });

  test("holding Enter does not pick up and drop in turn", () => {
    render(grid());
    const handle = pickUp("Move A");
    expect(fireEvent.keyDown(handle, { key: "Enter", repeat: true })).toBe(false);
    expect(handle.getAttribute("aria-pressed")).toBe("true");
  });

  test("says what the labels say", () => {
    render(
      grid({
        labels: { lifted: (label) => `${label} aufgenommen`, move: (label) => `${label} bewegen` },
      }),
    );
    pickUp("A bewegen");
    expect(screen.getByRole("status").textContent).toBe("A aufgenommen");
  });

  test("renders in place on the server", () => {
    expect(renderToString(grid())).toContain("grid-column:2 / span 1");
  });

  test("a part outside its parent says so", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<DndHandle />)).toThrow("DndHandle must be inside Dnd.");
    error.mockRestore();
  });
});
