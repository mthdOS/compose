---
"@compose/ui": minor
---

`Table` can sort, search, filter, select, hide columns and have pages.

- `useTable` holds the state and works out the rows. It is exported from `components/table` and needs no table library.
- `TableHead` takes `sort` and `onSort`, which make it a button, and `TableHead` and `TableCell` take `align`: `start`, `center` or `end`. The HTML `align` values no longer pass through.
- `TableSelectHead`, `TableSelectCell`, `TableEmpty`, `TableLoading` and `TablePagination` are new.
- `Table` takes `stickyHeader`, `scroll` and `containerClassName`.
- `TableRow` takes `selected`. A selected row has a line at its start as well as a fill.
- Rows are 40px tall, from 34px, so wrapped text has room between its lines.
- A checkbox in a cell has the same space on both sides, so its target no longer runs into the next column. The ones in `TableSelectHead` and `TableSelectCell` have a drawn edge.
- Headers start at the right in right-to-left text, and fills come from the shade tokens.
- Lines are drawn on the cells instead of the rows, and are 1px. A border class on `TableRow` no longer has an effect: put it on the cells.
