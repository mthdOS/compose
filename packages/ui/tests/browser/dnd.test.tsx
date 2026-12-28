import {
  Dnd,
  DndHandle,
  DndItem,
  type DndLayout,
  type DndProps,
  useDndColumns,
} from "@compose/ui/components/dnd";
import { Button } from "@compose/ui/components/button";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { expectAccessible, setTheme, settle, THEMES } from "./axe";
import { TAB } from "./keys";

/** Three 200px columns with 12px gaps, and 72px rows. */
const LAYOUT: DndLayout = [
  { id: "a", x: 0, y: 0, w: 1, h: 1 },
  { id: "b", x: 1, y: 0, w: 1, h: 1 },
  { id: "c", x: 0, y: 1, w: 2, h: 1 },
];
const COLUMN = 212;
const ROW = 84;

function Grid({ ids = ["a", "b", "c"], ...props }: DndProps & { ids?: readonly string[] }) {
  return (
    <div style={{ width: 624 }}>
      <Dnd aria-label="Grid" columns={3} defaultLayout={LAYOUT} {...props}>
        {ids.map((id) => (
          <DndItem id={id} key={id} label={id.toUpperCase()}>
            <DndHandle />
            <span data-testid={`${id}-text`}>{id}</span>
          </DndItem>
        ))}
      </Dnd>
    </div>
  );
}

const move = (name: string) => screen.getByRole("button", { name: `Move ${name}` });
const resize = (name: string) => screen.getByRole("button", { name: `Resize ${name}` });
const item = (name: string) => {
  const element = screen.getByTestId(`${name}-text`).closest<HTMLElement>("[data-slot=dnd-item]");
  if (!element) throw new Error(`No item ${name}`);
  return element;
};
const held = () => document.querySelector("[data-held]");

/** Where every item is drawn, as `id:column,row,width,height`. */
const places = () =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=dnd-item]")]
    .map((element) => {
      const { gridColumnStart, gridColumnEnd, gridRowStart, gridRowEnd } = element.style;
      const span = (value: string) => value.replace("span ", "");
      const id = element.querySelector("[data-testid]")?.textContent;
      return `${id}:${Number(gridColumnStart) - 1},${Number(gridRowStart) - 1},${span(gridColumnEnd)},${span(gridRowEnd)}`;
    })
    .join(" ");

const START = "a:0,0,1,1 b:1,0,1,1 c:0,1,2,1";

const centre = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};
const frame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

/**
 * Not 1, the real mouse: WebKit sends its own moves for that one while a page scrolls, with no button down,
 * which ends a drag.
 */
const FIRST_POINTER = 101;

/** A pointer whose every event the test sends, so a gesture can stop halfway. */
function pointer(type: "mouse" | "touch" = "mouse", pointerId = FIRST_POINTER) {
  const at = { x: 0, y: 0 };
  const send = async (name: string, target: EventTarget, init: PointerEventInit = {}) => {
    act(() => {
      target.dispatchEvent(
        new PointerEvent(name, {
          bubbles: true,
          buttons: 1,
          cancelable: true,
          clientX: at.x,
          clientY: at.y,
          isPrimary: pointerId === FIRST_POINTER,
          pointerId,
          pointerType: type,
          ...init,
        }),
      );
    });
    await frame();
  };
  return {
    cancel: () => send("pointercancel", document.body),
    down: (element: Element, from = centre(element)) => {
      Object.assign(at, from);
      return send("pointerdown", element);
    },
    by: async (x: number, y: number, init?: PointerEventInit) => {
      at.x += x;
      at.y += y;
      await send("pointermove", document.body, init);
    },
    up: () => send("pointerup", document.body, { buttons: 0 }),
  };
}

describe("pointer", () => {
  test("the item stays under the pointer, the others make room, and the drop reports the layout", async () => {
    const onLayoutChange = vi.fn();
    render(<Grid onLayoutChange={onLayoutChange} />);
    const from = item("a").getBoundingClientRect();
    const mouse = pointer();

    await mouse.down(move("A"));
    await mouse.by(2, 0);
    expect(held()).toBeNull();
    await mouse.by(COLUMN - 12, 10);
    const now = item("a").getBoundingClientRect();
    expect(now.left - from.left).toBeCloseTo(COLUMN - 10, 0);
    expect(now.top - from.top).toBeCloseTo(10, 0);
    expect(onLayoutChange).not.toHaveBeenCalled();

    await mouse.up();
    expect(places()).toBe("a:1,0,1,1 b:1,1,1,1 c:0,2,2,1");
    expect(onLayoutChange).toHaveBeenCalledExactlyOnceWith(
      [
        { id: "a", x: 1, y: 0, w: 1, h: 1 },
        { id: "b", x: 1, y: 1, w: 1, h: 1 },
        { id: "c", x: 0, y: 2, w: 2, h: 1 },
      ],
      { id: "a", kind: "move" },
    );
    await settle();
    expect(item("a").getBoundingClientRect().left - from.left).toBeCloseTo(COLUMN, 0);
    expect(item("a").getAttribute("style")).not.toMatch(/translate|width|height/);
  });

  test("caught while it settles, it carries on from where it is", async () => {
    document.documentElement.style.setProperty("--duration-overlay", "2s");
    try {
      render(<Grid />);
      const mouse = pointer();
      await mouse.down(move("A"));
      await mouse.by(COLUMN * 2 - 80, 40);
      await mouse.up();
      // Stopped partway, so that only the pointer moves the item from here.
      const [glide] = item("a").getAnimations();
      if (!glide) throw new Error("The item is not settling");
      glide.pause();
      glide.currentTime = 50;
      const from = item("a").getBoundingClientRect();
      await mouse.down(move("A"));
      await mouse.by(10, 0);
      const now = item("a").getBoundingClientRect();
      expect(now.left - from.left).toBeCloseTo(10, 0);
      expect(now.top - from.top).toBeCloseTo(0, 0);
      await mouse.cancel();
    } finally {
      document.documentElement.style.removeProperty("--duration-overlay");
    }
  });

  test("a drop where it started reports nothing", async () => {
    const onLayoutChange = vi.fn();
    render(<Grid onLayoutChange={onLayoutChange} />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(300, 200);
    await mouse.by(-300, -200);
    await mouse.up();
    expect(places()).toBe(START);
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  test.each(["Escape", "pointercancel"])("%s puts everything back", async (way) => {
    const onLayoutChange = vi.fn();
    render(<Grid onLayoutChange={onLayoutChange} />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN, 0);
    expect(places()).not.toBe(START);
    if (way === "Escape") await userEvent.keyboard("{Escape}");
    else await mouse.cancel();
    expect(held()).toBeNull();
    expect(places()).toBe(START);
    // What is left of the gesture must do nothing.
    await mouse.by(100, 100);
    await mouse.up();
    expect(places()).toBe(START);
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  test("Escape during a drag does not reach a dialog around the grid", async () => {
    const onKeyDown = vi.fn();
    render(
      // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
      <div onKeyDown={onKeyDown}>
        <Grid />
      </div>,
    );
    move("A").focus();
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(50, 0);
    await userEvent.keyboard("{Escape}");
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  test("ignores a second finger, a right click and a button that came up unseen", async () => {
    render(<Grid />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN, 0);
    const other = pointer("touch", FIRST_POINTER + 1);
    await other.down(move("C"));
    await other.by(200, 200);
    await other.up();
    expect(held()).toBe(item("a"));
    await mouse.by(1, 0, { buttons: 0 });
    expect(held()).toBeNull();
    expect(places()).toBe("a:1,0,1,1 b:1,1,1,1 c:0,2,2,1");

    act(() => {
      move("A").dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, button: 2, isPrimary: true }),
      );
    });
    await mouse.by(100, 100);
    expect(held()).toBeNull();
  });

  test("dragged far outside, it stays with the grid and lands inside it", async () => {
    render(<Grid />);
    const grid = screen.getByRole("list").getBoundingClientRect();
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(9000, 9000);
    const far = item("a").getBoundingClientRect();
    expect(far.right).toBeLessThan(grid.right + 25);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    await mouse.by(-18_000, -18_000);
    expect(item("a").getBoundingClientRect().left).toBeGreaterThan(grid.left - 25);
    await mouse.up();
    expect(places()).toBe(START);
  });

  test("the corner resizes, within the grid", async () => {
    render(<Grid />);
    const mouse = pointer();
    await mouse.down(resize("A"));
    await mouse.by(COLUMN, ROW);
    expect(item("a").getBoundingClientRect().width).toBeCloseTo(200 + COLUMN, 0);
    await mouse.by(5000, 0);
    await mouse.up();
    expect(places()).toBe("a:0,0,3,2 b:1,2,1,1 c:0,3,2,1");
    await settle();
    expect(item("a").getBoundingClientRect().width).toBeCloseTo(624, 0);
  });

  test("every edge pulls its own side", async () => {
    render(<Grid ids={["b"]} pack="none" resize="all" />);
    const { left, bottom } = item("b").getBoundingClientRect();
    const mouse = pointer();
    const edge = document.elementFromPoint(left - 2, bottom - 30);
    expect(edge).toHaveAttribute("data-slot", "dnd-edge");
    if (!edge) return;
    await mouse.down(edge);
    await mouse.by(-COLUMN, 0);
    expect(item("b").getBoundingClientRect().left).toBeCloseTo(left - COLUMN, 0);
    await mouse.up();
    expect(places()).toBe("b:0,0,2,1");
  });

  test("runs from the right in a right-to-left page", async () => {
    render(
      <div dir="rtl">
        <Grid />
      </div>,
    );
    const from = item("a").getBoundingClientRect();
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(-COLUMN, 0);
    expect(item("a").getBoundingClientRect().left).toBeCloseTo(from.left - COLUMN, 0);
    await mouse.up();
    expect(places()).toBe("a:1,0,1,1 b:1,1,1,1 c:0,2,2,1");
    await mouse.down(resize("C"));
    await mouse.by(-COLUMN, 0);
    await mouse.up();
    expect(places()).toContain("c:0,2,3,1");
    move("A").focus();
    await userEvent.keyboard("{Enter}{ArrowRight}{Enter}");
    expect(places()).toContain("a:0,0,1,1");
  });

  test("follows the pointer in a scaled parent", async () => {
    render(
      <div style={{ scale: "0.5", transformOrigin: "0 0" }}>
        <Grid />
      </div>,
    );
    const from = item("a").getBoundingClientRect();
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN / 2, 0);
    expect(item("a").getBoundingClientRect().left).toBeCloseTo(from.left + COLUMN / 2, 0);
    await mouse.up();
    expect(places()).toContain("a:1,0,1,1");
  });
});

describe("click to carry", () => {
  test("a click picks up, the item follows, and the next click drops without pressing anything", async () => {
    const onClick = vi.fn();
    render(
      <>
        <Grid />
        <Button onClick={onClick}>Outside</Button>
      </>,
    );
    await userEvent.click(move("A"));
    expect(item("a")).toHaveAttribute("data-held", "carry");
    expect(move("A")).toHaveAttribute("aria-pressed", "true");
    await userEvent.hover(screen.getByTestId("b-text"));
    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    expect(held()).toBeNull();
    expect(onClick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  test("a tap on the handle and a tap on a place moves it there", async () => {
    render(<Grid />);
    const finger = pointer("touch");
    const { x, y } = centre(move("A"));
    const tap = async (element: Element, clientX: number, clientY: number) => {
      await finger.down(element, { x: clientX, y: clientY });
      await finger.up();
      act(() => {
        element.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            clientX,
            clientY,
            detail: 1,
          }),
        );
      });
      await frame();
    };
    await tap(move("A"), x, y);
    expect(item("a")).toHaveAttribute("data-held", "carry");
    await tap(screen.getByRole("list"), x + COLUMN * 2, y);
    expect(held()).toBeNull();
    expect(places()).toBe("a:2,0,1,1 b:1,0,1,1 c:0,1,2,1");
  });

  test("arrow keys take over from the pointer", async () => {
    render(<Grid />);
    await userEvent.click(move("A"));
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(item("a")).toHaveAttribute("data-held", "keys");
    await userEvent.keyboard("{Enter}");
    expect(places()).toContain("a:2,0,1,1");
  });
});

describe("keyboard", () => {
  test("picks up, moves, says where it is, and drops", async () => {
    render(<Grid />);
    const status = screen.getByRole("status");
    await userEvent.keyboard(TAB);
    expect(move("A")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(status).toHaveTextContent("A picked up at column 1, row 1.");
    await userEvent.keyboard("{ArrowRight}");
    expect(status).toHaveTextContent("Column 2, row 1.");
    await userEvent.keyboard("{ArrowUp}");
    expect(status).toHaveTextContent("A can't move further that way.");
    await userEvent.keyboard(" ");
    expect(status).toHaveTextContent("A dropped at column 2, row 1.");
    expect(move("A")).toHaveFocus();
    expect(places()).toBe("a:1,0,1,1 b:1,1,1,1 c:0,2,2,1");
  });

  test("the corner resizes, and Escape restores", async () => {
    render(<Grid />);
    resize("A").focus();
    await userEvent.keyboard("{Enter}{ArrowDown}{ArrowRight}");
    expect(screen.getByRole("status")).toHaveTextContent("2 columns by 2 rows.");
    await userEvent.keyboard("{Escape}");
    expect(places()).toBe(START);
    expect(resize("A")).toHaveFocus();
  });

  test("Tab drops the item and moves on", async () => {
    render(<Grid />);
    move("A").focus();
    await userEvent.keyboard(`{Enter}{ArrowRight}${TAB}`);
    expect(held()).toBeNull();
    expect(resize("A")).toHaveFocus();
    expect(places()).toContain("a:1,0,1,1");
  });

  test("a press on the page drops it too", async () => {
    render(
      <>
        <Grid />
        <p>Elsewhere</p>
      </>,
    );
    move("A").focus();
    await userEvent.keyboard("{Enter}{ArrowRight}");
    await userEvent.click(screen.getByText("Elsewhere"));
    expect(held()).toBeNull();
    expect(places()).toContain("a:1,0,1,1");
  });
});

describe("surface", () => {
  const surface = (onClick = () => {}) => (
    <div style={{ width: 624 }}>
      <Dnd aria-label="Grid" columns={3} defaultLayout={LAYOUT} drag="surface">
        <DndItem id="a" label="A">
          <span data-testid="a-text">a</span>
          <Button onClick={onClick}>Open</Button>
          <input aria-label="Name" />
        </DndItem>
        <DndItem id="b" label="B">
          <span data-testid="b-text">b</span>
        </DndItem>
      </Dnd>
    </div>
  );

  test("drags from its content but not from its controls", async () => {
    const onClick = vi.fn();
    render(surface(onClick));
    const mouse = pointer();
    for (const control of [
      screen.getByRole("button", { name: "Open" }),
      screen.getByRole("textbox"),
    ]) {
      await mouse.down(control);
      await mouse.by(100, 50);
      expect(held()).toBeNull();
      await mouse.up();
    }
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onClick).toHaveBeenCalledOnce();
    await mouse.down(screen.getByTestId("a-text"));
    await mouse.by(COLUMN, 0);
    expect(held()).toBe(item("a"));
    await mouse.up();
  });

  test("a finger has to rest first: a swipe scrolls, a long press lifts", async () => {
    render(surface());
    const finger = pointer("touch");
    await finger.down(screen.getByTestId("a-text"));
    await finger.by(0, 30);
    await wait(300);
    expect(held()).toBeNull();
    await finger.up();

    await finger.down(screen.getByTestId("a-text"));
    await wait(300);
    expect(held()).toBe(item("a"));
    const touch = new Event("touchmove", { bubbles: true, cancelable: true });
    item("a").dispatchEvent(touch);
    expect(touch.defaultPrevented).toBe(true);
    await finger.by(COLUMN * 2, 0);
    await finger.up();
    expect(places()).toContain("a:2,0,1,1");
    const after = new Event("touchmove", { bubbles: true, cancelable: true });
    item("a").dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  test("still works from the keyboard", async () => {
    render(surface());
    await userEvent.keyboard(TAB);
    expect(move("A")).toHaveFocus();
    await userEvent.keyboard("{Enter}{ArrowRight}{Enter}");
    expect(places()).toContain("a:1,0,1,1");
  });

  test("a grid inside an item keeps its own drags", async () => {
    render(
      <Dnd
        aria-label="Outer"
        columns={1}
        defaultLayout={[{ h: 4, id: "o", w: 1, x: 0, y: 0 }]}
        drag="surface"
      >
        <DndItem id="o" label="Outer item">
          <Grid drag="surface" />
        </DndItem>
      </Dnd>,
    );
    const mouse = pointer();
    await mouse.down(screen.getByTestId("a-text"));
    await mouse.by(COLUMN, 0);
    expect([...document.querySelectorAll("[data-held]")]).toEqual([item("a")]);
    await mouse.up();
  });
});

describe("changes in the middle of a drag", () => {
  test("the dragged item is removed", async () => {
    const { rerender } = render(<Grid />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN, 0);
    rerender(<Grid ids={["b", "c"]} />);
    expect(held()).toBeNull();
    expect(document.querySelector("[data-slot=dnd-placeholder]")).toBeNull();
    await mouse.by(10, 10);
    await mouse.up();
    expect(places()).toBe("b:1,0,1,1 c:0,1,2,1");
  });

  test("another item arrives, and the drag goes on", async () => {
    const { rerender } = render(<Grid ids={["a", "b"]} />);
    const from = item("a").getBoundingClientRect();
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN, 0);
    rerender(<Grid ids={["a", "b", "c", "new"]} />);
    expect(held()).toBe(item("a"));
    await mouse.by(0, 1);
    expect(item("a").getBoundingClientRect().left).toBeCloseTo(from.left + COLUMN, 0);
    await mouse.up();
    expect(places()).toBe("a:1,0,1,1 b:1,1,1,1 c:0,2,2,1 new:0,3,1,1");
  });

  test("the grid gets narrower, and the item stays under the pointer", async () => {
    render(<Grid />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(100, 20);
    const before = item("a").getBoundingClientRect();
    const box = screen.getByRole("list").parentElement?.parentElement;
    if (box) box.style.width = "324px";
    await mouse.by(1, 0);
    expect(item("a").getBoundingClientRect().left).toBeCloseTo(before.left + 1, 0);
    await mouse.up();
    expect(places()).toContain("a:1,0,1,1");
  });

  test("the grid goes away", async () => {
    const { unmount } = render(<Grid />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(50, 0);
    unmount();
    await mouse.by(50, 0);
    await mouse.up();
    const select = new Event("selectstart", { bubbles: true, cancelable: true });
    document.body.dispatchEvent(select);
    expect(select.defaultPrevented).toBe(false);
  });

  test("an owner that refuses the change gets its own layout back", async () => {
    render(<Grid layout={LAYOUT} onLayoutChange={() => {}} />);
    const mouse = pointer();
    await mouse.down(move("A"));
    await mouse.by(COLUMN, 0);
    await mouse.up();
    expect(places()).toBe(START);
  });
});

test("scrolls a scroller when the pointer nears its edge, and stops at the end of the grid", async () => {
  const tall = Array.from({ length: 12 }, (_, y) => ({ h: 1, id: `${y}`, w: 3, x: 0, y }));
  render(
    <div data-testid="scroller" style={{ height: 300, overflow: "auto", width: 624 }}>
      <Dnd aria-label="Grid" columns={3} defaultLayout={tall}>
        {tall.map(({ id }) => (
          <DndItem id={id} key={id} label={id}>
            <DndHandle />
            <span data-testid={`${id}-text`}>{id}</span>
          </DndItem>
        ))}
      </Dnd>
    </div>,
  );
  const scroller = screen.getByTestId("scroller");
  const height = scroller.scrollHeight;
  const mouse = pointer();
  await mouse.down(move("0"));
  await mouse.by(0, 265);
  // Every frame scrolls until there is nowhere left to go.
  let before: number;
  do {
    before = scroller.scrollTop;
    await frame();
    await frame();
  } while (scroller.scrollTop !== before);
  expect(before).toBeGreaterThan(height - 330);
  expect(scroller.scrollHeight).toBeLessThan(height + 30);
  await mouse.up();
  expect(places()).toContain("0:0,11,3,1");
});

test("survives layouts and widths that make no sense", async () => {
  const layout: DndLayout = [
    { id: "a", x: Number.NaN, y: -4, w: 99, h: 0 },
    { id: "a", x: 0, y: 0, w: 1, h: 1 },
    { id: "gone", x: 0, y: 0, w: 1, h: 9 },
  ];
  const { rerender } = render(<Grid columns={0} layout={layout} />);
  expect(places()).toBe("a:0,0,1,1 b:0,1,1,1 c:0,2,1,1");
  rerender(
    <div style={{ width: 0 }}>
      <Dnd aria-label="Grid" columns={12} layout={LAYOUT}>
        <DndItem id="a" label="A">
          <DndHandle />
          <span data-testid="a-text">a</span>
        </DndItem>
      </Dnd>
    </div>,
  );
  const mouse = pointer();
  await mouse.down(move("A"));
  await mouse.by(40, 40);
  await mouse.up();
  expect(held()).toBeNull();
});

test("useDndColumns follows the element's width", async () => {
  function Columns() {
    const ref = useRef<HTMLDivElement>(null);
    return (
      <div data-testid="box" ref={ref} style={{ width: 700 }}>
        {useDndColumns(ref, { 0: 2, 480: 6 })}
      </div>
    );
  }
  render(<Columns />);
  const box = screen.getByTestId("box");
  expect(box).toHaveTextContent("6");
  box.style.width = "300px";
  await waitFor(() => expect(box).toHaveTextContent("2"));
});

describe.each(THEMES)("%s theme", (theme) => {
  test("a held item meets WCAG AA", async () => {
    setTheme(theme);
    render(<Grid resize="all" />);
    move("A").focus();
    await userEvent.keyboard("{Enter}{ArrowRight}");
    await expectAccessible();
  });
});
