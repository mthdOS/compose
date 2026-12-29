import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableLoading,
  TablePagination,
  TableRow,
  TableSelectCell,
  TableSelectHead,
} from "@compose/ui/components/table";
import { type TableColumn, type UseTableOptions, useTable } from "@compose/ui/hooks/use-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectAccessible, setTheme, THEMES } from "./axe";
import { TAB } from "./keys";

interface Person {
  id: string;
  name: string;
  age: number | null;
}

const PEOPLE: Person[] = [
  { age: 31, id: "1", name: "Émile" },
  { age: 9, id: "2", name: "Ada" },
  { age: null, id: "3", name: "Zoe" },
  { age: 31, id: "4", name: "Bea" },
  { age: 100, id: "5", name: "Cal" },
];

const COLUMNS: TableColumn<Person>[] = [
  { id: "name", label: "Name", sort: true },
  { align: "end", cell: ({ age }) => age ?? "–", id: "age", label: "Age", sort: true },
];

function People(props: Partial<UseTableOptions<Person>> & { stickyHeader?: boolean }) {
  const { stickyHeader, ...options } = props;
  const table = useTable({
    columns: COLUMNS,
    data: PEOPLE,
    getRowId: ({ id }) => id,
    ...options,
  });
  return (
    <div>
      <input
        aria-label="Search people"
        onChange={(event) => table.setSearch(event.target.value)}
        value={table.search}
      />
      {table.allColumns.map((column) => (
        <button
          disabled={!column.canHide}
          key={column.id}
          onClick={() => column.setVisible(!column.visible)}
          type="button"
        >
          Toggle {column.label}
        </button>
      ))}
      <span data-testid="selected">{table.selectedIds.join(" ")}</span>
      <Table
        aria-label="People"
        containerClassName={stickyHeader ? "max-h-32" : undefined}
        stickyHeader={stickyHeader}
      >
        <TableHeader>
          <TableRow>
            <TableSelectHead {...table.selectPage} label="Select all on this page" />
            {table.columns.map((column) => (
              <TableHead key={column.id} {...column.head} />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.id} selected={row.selected}>
              <TableSelectCell {...row.select} label={`Select ${row.data.name}`} />
              {table.columns.map((column) => (
                <TableCell align={column.align} key={column.id}>
                  {column.render(row.data)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {table.rows.length === 0 && (
            <TableEmpty colSpan={table.columns.length + 1}>Nobody matches.</TableEmpty>
          )}
        </TableBody>
      </Table>
      <TablePagination {...table.pages} />
    </div>
  );
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).queryAllByRole("cell")[1]?.textContent)
    .join(" ");
const header = (name: string) => screen.getByRole("columnheader", { name });
const button = (name: string) => screen.getByRole("button", { name });
/** Waits, because a Checkbox draws itself a moment after React does. */
const checkbox = (name: string) => screen.findByRole("checkbox", { name });
const press = async (element: Element) => userEvent.click(element);
const selected = () => screen.getByTestId("selected").textContent;
/** A checkbox reports a press a moment after it, and draws a new state a moment after that. */
const expectSelected = (ids: string) => expect.poll(selected).toBe(ids);
const expectChecked = (name: string, state: "true" | "false" | "mixed") =>
  expect
    .poll(() => screen.queryByRole("checkbox", { name })?.getAttribute("aria-checked"))
    .toBe(state);

describe("sorting", () => {
  test("a press goes from ascending to descending to unsorted, and empty values stay last", async () => {
    render(<People />);
    expect(header("Age").getAttribute("aria-sort")).toBeNull();
    await press(button("Age"));
    expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
    expect(names()).toBe("Ada Émile Bea Cal Zoe");
    await press(button("Age"));
    expect(header("Age").getAttribute("aria-sort")).toBe("descending");
    expect(names()).toBe("Cal Émile Bea Ada Zoe");
    await press(button("Age"));
    expect(header("Age").getAttribute("aria-sort")).toBeNull();
    expect(names()).toBe("Émile Ada Zoe Bea Cal");
  });

  test("works from the keyboard and keeps focus on the header", async () => {
    render(<People locale="en" />);
    button("Name").focus();
    await userEvent.keyboard("{Enter}");
    expect(names()).toBe("Ada Bea Cal Émile Zoe");
    await userEvent.keyboard(" ");
    expect(names()).toBe("Zoe Émile Cal Bea Ada");
    expect(document.activeElement).toBe(button("Name"));
    await userEvent.keyboard(TAB);
    expect(document.activeElement).toBe(button("Age"));
  });

  test("Shift adds a second column", async () => {
    const onSortingChange = vi.fn();
    render(<People onSortingChange={onSortingChange} />);
    await press(button("Age"));
    await userEvent.keyboard("{Shift>}");
    await press(button("Name"));
    await userEvent.keyboard("{/Shift}");
    expect(onSortingChange).toHaveBeenLastCalledWith([
      { desc: false, id: "age" },
      { desc: false, id: "name" },
    ]);
    expect(names()).toBe("Ada Bea Émile Cal Zoe");
  });

  test("Shift does not select text on the way", async () => {
    render(<People />);
    getSelection()?.setBaseAndExtent(document.body, 0, document.body, 0);
    await userEvent.keyboard("{Shift>}");
    await press(button("Age"));
    await userEvent.keyboard("{/Shift}");
    expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
    expect(getSelection()?.toString()).toBe("");
  });

  test("the arrow does not change a column's width", async () => {
    render(<People />);
    const before = header("Name").getBoundingClientRect().width;
    await press(button("Name"));
    expect(header("Name").getBoundingClientRect().width).toBeCloseTo(before, 1);
  });

  test("a header lines up with the numbers under it", () => {
    render(<People />);
    const edge = (node: Node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().right;
    };
    const label = [...button("Age").childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    const cell = screen.getByRole("cell", { name: "100" });
    if (!label) throw new Error("No label");
    expect(edge(label)).toBeCloseTo(edge(cell), 0);
  });
});

describe("search, pages and columns", () => {
  const defaultPagination = { pageIndex: 0, pageSize: 2 };

  test("a search goes back to the first page and says how many rows it found", async () => {
    render(<People defaultPagination={defaultPagination} />);
    expect(screen.getByRole("status").textContent).toBe("1–2 of 5");
    await press(button("Next"));
    expect(names()).toBe("Zoe Bea");
    await userEvent.fill(screen.getByRole("textbox"), "emile");
    expect(names()).toBe("Émile");
    expect(screen.getByRole("status").textContent).toBe("1–1 of 1");
    await userEvent.fill(screen.getByRole("textbox"), "nobody");
    expect(screen.getByText("Nobody matches.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("No rows");
  });

  test("the last page keeps focus on Next, which stops", async () => {
    const onPaginationChange = vi.fn();
    render(
      <People defaultPagination={defaultPagination} onPaginationChange={onPaginationChange} />,
    );
    button("Next").focus();
    await userEvent.keyboard("{Enter}{Enter}{Enter}");
    expect(names()).toBe("Cal");
    expect(onPaginationChange).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(button("Next"));
    expect(button("Next").getAttribute("aria-disabled")).toBe("true");
  });

  test("a page that no longer exists becomes the last one", () => {
    const props = { defaultPagination: { pageIndex: 2, pageSize: 2 } };
    const { rerender } = render(<People {...props} />);
    expect(names()).toBe("Cal");
    rerender(<People {...props} data={PEOPLE.slice(0, 3)} />);
    expect(names()).toBe("Zoe");
  });

  test("the last visible column cannot be hidden", async () => {
    render(<People />);
    await press(button("Toggle Age"));
    expect(screen.queryByRole("columnheader", { name: "Age" })).toBeNull();
    expect(button("Toggle Name").hasAttribute("disabled")).toBe(true);
    await press(button("Toggle Age"));
    expect(header("Age")).toBeTruthy();
  });

  test("a server can do every step", async () => {
    const onPaginationChange = vi.fn();
    const onSortingChange = vi.fn();
    render(
      <People
        data={PEOPLE.slice(0, 2)}
        manual
        onPaginationChange={onPaginationChange}
        onSortingChange={onSortingChange}
        pagination={{ pageIndex: 3, pageSize: 2 }}
        rowCount={41}
      />,
    );
    expect(names()).toBe("Émile Ada");
    expect(screen.getByRole("status").textContent).toBe("7–8 of 41");
    await press(button("Name"));
    expect(names()).toBe("Émile Ada");
    expect(onSortingChange).toHaveBeenCalledWith([{ desc: false, id: "name" }]);
    expect(onPaginationChange).toHaveBeenCalledWith({ pageIndex: 0, pageSize: 2 });
  });
});

test("lines sit between the rows, and a class on a cell changes its own", () => {
  render(
    <Table aria-label="Prices">
      <TableHeader>
        <TableRow>
          <TableHead className="border-b-4">Item</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Pen</TableCell>
          <TableCell className="border-b-2 border-primary">€2</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Ink</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
        </TableRow>
      </TableFooter>
    </Table>,
  );
  const style = (text: string) => getComputedStyle(screen.getByText(text));
  expect(style("Item").borderBottomWidth).toBe("4px");
  expect(style("Pen").borderBottomWidth).toBe("1px");
  expect(style("€2").borderBottomWidth).toBe("2px");
  expect(style("€2").borderBottomColor).not.toBe(style("Pen").borderBottomColor);
  expect(style("Ink").borderBottomWidth).toBe("0px");
  expect(style("Total").borderTopWidth).toBe("1px");
});

describe("selection", () => {
  test("the header selects this page, shows a dash for some, and keeps the other pages", async () => {
    render(<People defaultPagination={{ pageIndex: 0, pageSize: 2 }} />);
    const ALL = "Select all on this page";
    const head = () => checkbox(ALL);
    await press(await checkbox("Select Ada"));
    await expectChecked(ALL, "mixed");
    await press(await head());
    await expectChecked(ALL, "true");
    await expectSelected("1 2");
    await press(button("Next"));
    await expectChecked(ALL, "false");
    await press(await head());
    await expectSelected("1 2 3 4");
    await press(await head());
    await expectSelected("1 2");
  });

  test("works from the keyboard and marks the row", async () => {
    render(<People />);
    (await checkbox("Select Zoe")).focus();
    await userEvent.keyboard(" ");
    await expectSelected("3");
    const row = (await checkbox("Select Zoe")).closest("tr");
    expect(row?.dataset.state).toBe("selected");
    const cell = row?.firstElementChild;
    if (!cell) throw new Error("No cell");
    expect(getComputedStyle(cell, "::before").borderInlineStartWidth).toBe("2px");
    expect(screen.getByRole("status").textContent).toBe("1–5 of 5 · 1 selected");
  });

  test("rows that cannot be selected are left out of all", async () => {
    render(<People canSelect={({ age }) => age !== null} />);
    await press(await checkbox("Select all on this page"));
    await expectSelected("1 2 4 5");
    await expectChecked("Select all on this page", "true");
  });

  test("a row that leaves the data leaves the selection", async () => {
    const { rerender } = render(<People defaultSelection={{ 1: true, 2: true }} />);
    await expectSelected("1 2");
    rerender(<People data={PEOPLE.slice(1)} />);
    await expectSelected("2");
  });

  test("the app can hold the state", async () => {
    function Held() {
      const [selection, setSelection] = useState<Readonly<Record<string, boolean>>>({ 5: true });
      return <People onSelectionChange={setSelection} selection={selection} />;
    }
    render(<Held />);
    await press(await checkbox("Select Cal"));
    await press(await checkbox("Select Ada"));
    await expectSelected("2");
  });
});

describe("layout", () => {
  test("a sticky header stays while the rows scroll, and does not cover the focused row", async () => {
    render(<People stickyHeader />);
    const viewport = screen.getByRole("table").parentElement;
    if (!viewport) throw new Error("No viewport");
    const top = header("Name").getBoundingClientRect().top;
    viewport.scrollTop = 1000;
    await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(20));
    expect(header("Name").getBoundingClientRect().top).toBeCloseTo(top, 0);
    (await checkbox("Select Ada")).focus();
    const ada = await checkbox("Select Ada");
    await waitFor(() =>
      expect(ada.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        header("Name").getBoundingClientRect().bottom,
      ),
    );
  });

  test("without the scroll area the header sticks to the page", () => {
    render(
      <Table scroll={false} stickyHeader>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 80 }, (_, row) => (
            <TableRow key={row}>
              <TableCell>{row}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>,
    );
    window.scrollTo(0, 900);
    expect(header("Name").getBoundingClientRect().top).toBeCloseTo(0, 0);
    window.scrollTo(0, 0);
  });

  test("right to left, text starts at the right and the marker follows", async () => {
    render(
      <div dir="rtl">
        <People defaultSelection={{ 1: true }} />
      </div>,
    );
    expect(getComputedStyle(header("Name")).textAlign).toBe("start");
    const cell = (await checkbox("Select Émile")).closest("td");
    if (!cell) throw new Error("No cell");
    expect(getComputedStyle(cell, "::before").right).toBe("0px");
    expect(cell.getBoundingClientRect().left).toBeGreaterThan(
      screen.getByRole("cell", { name: "Émile" }).getBoundingClientRect().left,
    );
  });

  test("an empty message stays on screen beside wide columns", async () => {
    await page.viewport(320, 640);
    render(
      <Table>
        <TableHeader>
          <TableRow>
            {Array.from({ length: 12 }, (_, column) => (
              <TableHead key={column}>Column {column}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableEmpty colSpan={12}>No rows yet.</TableEmpty>
        </TableBody>
      </Table>,
    );
    const { left, right } = screen.getByText("No rows yet.").getBoundingClientRect();
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(320);
  });

  test("a loading row is as tall as a full one", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>Ada</TableCell>
          </TableRow>
          <TableLoading columns={1} rows={1} />
        </TableBody>
      </Table>,
    );
    const [full, loading] = screen.getAllByRole("row");
    expect(loading?.textContent).toBe("Loading");
    // The first row also has the line between the two.
    expect(full?.getBoundingClientRect().height).toBeCloseTo(
      (loading?.getBoundingClientRect().height ?? 0) + 1,
      0,
    );
  });
});

describe.each(THEMES)("%s", (theme) => {
  test("has no WCAG A or AA failures, sorted, selected and paged", async () => {
    setTheme(theme);
    const { rerender } = render(
      <People
        defaultPagination={{ pageIndex: 0, pageSize: 3 }}
        defaultSelection={{ 1: true }}
        defaultSorting={[
          { desc: false, id: "age" },
          { desc: true, id: "name" },
        ]}
      />,
    );
    await expectAccessible();
    rerender(<People data={[]} />);
    await expectAccessible();
  });
});
