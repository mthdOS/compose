import { describe, expect, test } from "vitest";
import {
  clampPage,
  countPages,
  filterRows,
  pageRows,
  selectRows,
  sortRows,
  type TableField,
  toggleSort,
} from "@compose/ui/lib/table";

interface Row {
  id: string;
  name?: string | null;
  size?: unknown;
  due?: Date;
}

const FIELDS: TableField<Row>[] = [
  { id: "id" },
  { id: "name", sort: true },
  { id: "size", sort: true },
  { id: "due", sort: true },
];

const ids = (rows: readonly Row[]) => rows.map(({ id }) => id).join(" ");
const asc = (id: string) => [{ desc: false, id }];
const desc = (id: string) => [{ desc: true, id }];

describe("sortRows", () => {
  const sizes = (...values: unknown[]): Row[] =>
    values.map((size, index) => ({ id: String.fromCodePoint(97 + index), size }));

  test("numbers inside text sort by their size", () => {
    const rows = sizes("item 10", "item 2", "Item 1");
    expect(ids(sortRows(rows, FIELDS, asc("size")))).toBe("c b a");
    expect(ids(sortRows(rows, FIELDS, desc("size")))).toBe("a b c");
  });

  test("numbers, big integers, booleans and dates sort by value", () => {
    expect(ids(sortRows(sizes(10, 9, -1.5), FIELDS, asc("size")))).toBe("c b a");
    expect(ids(sortRows(sizes(10n, 9, 11n), FIELDS, asc("size")))).toBe("b a c");
    expect(ids(sortRows(sizes(true, false), FIELDS, asc("size")))).toBe("b a");
    const dates = sizes(new Date(2026, 1), new Date(2025, 1), new Date(2025, 11));
    expect(ids(sortRows(dates, FIELDS, asc("size")))).toBe("b c a");
  });

  test("empty values go last in both directions", () => {
    const rows = sizes(null, 2, undefined, 1, "", Number.NaN, new Date("nonsense"));
    expect(ids(sortRows(rows, FIELDS, asc("size")))).toBe("d b a c e f g");
    expect(ids(sortRows(rows, FIELDS, desc("size")))).toBe("b d a c e f g");
  });

  test("numbers go before text in a mixed column", () => {
    expect(ids(sortRows(sizes("2", 10, "1", 3), FIELDS, asc("size")))).toBe("d b c a");
  });

  test("ties keep their order, and the next column settles them", () => {
    const rows: Row[] = [
      { id: "a", name: "x", size: 2 },
      { id: "b", name: "y", size: 1 },
      { id: "c", name: "x", size: 1 },
    ];
    expect(ids(sortRows(rows, FIELDS, asc("name")))).toBe("a c b");
    expect(ids(sortRows(rows, FIELDS, desc("name")))).toBe("b a c");
    expect(ids(sortRows(rows, FIELDS, [...asc("name"), ...asc("size")]))).toBe("c a b");
  });

  test("a column can compare rows itself", () => {
    const order = ["low", "high"];
    const field: TableField<Row> = {
      id: "name",
      sort: (a, b) => order.indexOf(a.name ?? "") - order.indexOf(b.name ?? ""),
    };
    const rows: Row[] = [
      { id: "a", name: "high" },
      { id: "b", name: "low" },
    ];
    expect(ids(sortRows(rows, [field], asc("name")))).toBe("b a");
    expect(ids(sortRows(rows, [field], desc("name")))).toBe("a b");
  });

  test("uses the locale it is given", () => {
    const rows = sizes("ö", "z");
    expect(ids(sortRows(rows, FIELDS, asc("size"), "de"))).toBe("a b");
    expect(ids(sortRows(rows, FIELDS, asc("size"), "sv"))).toBe("b a");
  });

  test("returns the same array when no column sorts, and never changes it", () => {
    const rows = Object.freeze(sizes(2, 1));
    expect(sortRows(rows, FIELDS, [])).toBe(rows);
    expect(sortRows(rows, FIELDS, asc("id"))).toBe(rows);
    expect(sortRows(rows, FIELDS, asc("gone"))).toBe(rows);
    expect(ids(sortRows(rows, FIELDS, asc("size")))).toBe("b a");
  });
});

describe("filterRows", () => {
  const rows: Row[] = [
    { id: "a", name: "Café Royal", size: 12 },
    { id: "b", name: "Bar", size: 3, due: new Date(2026, 0, 2) },
    { id: "c", name: null, size: 12 },
  ];
  const found = (search: string, filters: { id: string; value: unknown }[] = [], fields = FIELDS) =>
    ids(filterRows(rows, fields, search, filters));

  test("ignores case, accents and the space around words", () => {
    expect(found("  cafe ")).toBe("a");
    expect(found("CAFÉ")).toBe("a");
  });

  test("every word has to be in the row, in any column", () => {
    expect(found("royal 12")).toBe("a");
    expect(found("royal 3")).toBe("");
  });

  test("no word matches across two columns", () => {
    expect(found("bar3")).toBe("");
  });

  test("dates are only searched through the text the column gives", () => {
    expect(found("2026")).toBe("");
    const due: TableField<Row> = { id: "due", search: ({ due }) => (due ? "2 Jan 2026" : "") };
    expect(found("jan", [], [due])).toBe("b");
    expect(found("bar", [], [{ id: "name", search: false }])).toBe("");
  });

  test("filters match a list, part of the text, or the value itself", () => {
    expect(found("", [{ id: "size", value: 12 }])).toBe("a c");
    expect(found("", [{ id: "size", value: [3, 4] }])).toBe("b");
    expect(found("", [{ id: "name", value: "ro" }])).toBe("a");
    expect(found("cafe", [{ id: "size", value: 3 }])).toBe("");
  });

  test("a column can filter rows itself", () => {
    const size: TableField<Row> = {
      filter: (row, least) => Number(row.size) >= Number(least),
      id: "size",
    };
    expect(found("", [{ id: "size", value: 10 }], [size])).toBe("a c");
  });

  test("blank and unknown filters are ignored", () => {
    for (const value of [undefined, null, "", []]) {
      expect(filterRows(rows, FIELDS, " ", [{ id: "size", value }])).toBe(rows);
    }
    expect(filterRows(rows, FIELDS, "", [{ id: "gone", value: 1 }])).toBe(rows);
  });
});

describe("pages", () => {
  test("the last page holds what is left", () => {
    expect(countPages(11, 5)).toBe(3);
    expect(pageRows([1, 2, 3, 4, 5, 6, 7], { pageIndex: 1, pageSize: 5 })).toEqual([6, 7]);
  });

  test("a table with no rows, or with no limit, has one page", () => {
    expect(countPages(0, 5)).toBe(1);
    expect(countPages(50, Infinity)).toBe(1);
    expect(countPages(50, 0)).toBe(1);
    expect(pageRows([1, 2], { pageIndex: 0, pageSize: Infinity })).toEqual([1, 2]);
  });

  test("a page past either end becomes the nearest one", () => {
    expect(clampPage({ pageIndex: 9, pageSize: 5 }, 11).pageIndex).toBe(2);
    expect(clampPage({ pageIndex: -1, pageSize: 5 }, 11).pageIndex).toBe(0);
    expect(clampPage({ pageIndex: Number.NaN, pageSize: 5 }, 11).pageIndex).toBe(0);
    const inside = { pageIndex: 1, pageSize: 5 };
    expect(clampPage(inside, 11)).toBe(inside);
  });
});

describe("toggleSort", () => {
  test("goes from ascending to descending to unsorted", () => {
    const first = toggleSort([], "name");
    expect(first).toEqual(asc("name"));
    const second = toggleSort(first, "name");
    expect(second).toEqual(desc("name"));
    expect(toggleSort(second, "name")).toEqual([]);
  });

  test("replaces the other columns, or keeps them in place", () => {
    const sorting = [...asc("name"), ...asc("size")];
    expect(toggleSort(sorting, "due")).toEqual(asc("due"));
    expect(toggleSort(sorting, "due", true)).toEqual([...sorting, ...asc("due")]);
    expect(toggleSort(sorting, "name", true)).toEqual([...desc("name"), ...asc("size")]);
    expect(toggleSort([...desc("name"), ...asc("size")], "name", true)).toEqual(asc("size"));
  });
});

test("selectRows changes the rows it is given and keeps the rest", () => {
  expect(selectRows({ a: true, b: false }, ["c"], true)).toEqual({ a: true, c: true });
  expect(selectRows({ a: true, c: true }, ["a", "z"], false)).toEqual({ c: true });
  expect(Object.keys(selectRows({}, ["__proto__"], true))).toEqual(["__proto__"]);
});
