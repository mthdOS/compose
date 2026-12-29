import { Button } from "@compose/ui/components/button";
import { Input } from "@compose/ui/components/input";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "@compose/ui/components/menu";
import {
  Table,
  TableBody,
  TableCell,
  type TableColumn,
  TableEmpty,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
  TableSelectCell,
  TableSelectHead,
  useTable,
} from "@compose/ui/components/table";
import { useRef } from "react";

type Invoice = { id: string; client: string; due: string; total: number };

const INVOICES: Invoice[] = [
  { id: "INV-9", client: "Orla Studio", due: "2027-01-12", total: 1280 },
  { id: "INV-10", client: "Café Lumen", due: "2027-01-03", total: 960 },
  { id: "INV-11", client: "Northwind", due: "2026-12-28", total: 2415.5 },
  { id: "INV-12", client: "Harbour Press", due: "2027-02-01", total: 320 },
  { id: "INV-13", client: "Orla Studio", due: "2027-01-20", total: 75 },
  { id: "INV-14", client: "Field Notes", due: "2026-12-19", total: 5100 },
  { id: "INV-15", client: "Café Lumen", due: "2027-01-15", total: 640 },
];

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const euros = new Intl.NumberFormat("en-IE", { currency: "EUR", style: "currency" });

const COLUMNS: TableColumn<Invoice>[] = [
  { id: "id", label: "Invoice", sort: true },
  { id: "client", label: "Client", sort: true },
  {
    id: "due",
    label: "Due",
    sort: true,
    cell: ({ due }) => date.format(new Date(due)),
    search: ({ due }) => date.format(new Date(due)),
  },
  {
    id: "total",
    label: "Total",
    align: "end",
    sort: true,
    cell: ({ total }) => euros.format(total),
  },
];

export default function TableData() {
  const search = useRef<HTMLInputElement>(null);
  const table = useTable({
    data: INVOICES,
    columns: COLUMNS,
    getRowId: (invoice) => invoice.id,
    defaultPagination: { pageIndex: 0, pageSize: 5 },
    locale: "en",
  });

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Search invoices"
          className="min-w-0 flex-1"
          onChange={(event) => table.setSearch(event.target.value)}
          placeholder="Search invoices"
          ref={search}
          type="search"
          value={table.search}
        />
        <Menu>
          <MenuTrigger render={<Button variant="raised" />}>Columns</MenuTrigger>
          <MenuPopup align="end">
            {table.allColumns.map((column) => (
              <MenuCheckboxItem
                checked={column.visible}
                disabled={!column.canHide}
                key={column.id}
                onCheckedChange={column.setVisible}
              >
                {column.label}
              </MenuCheckboxItem>
            ))}
          </MenuPopup>
        </Menu>
      </div>
      <Table aria-label="Invoices">
        <TableHeader>
          <TableRow>
            <TableSelectHead {...table.selectPage} label="Select all invoices on this page" />
            {table.columns.map((column) => (
              <TableHead key={column.id} {...column.head} />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.id} selected={row.selected}>
              <TableSelectCell {...row.select} label={`Select ${row.id}`} />
              {table.columns.map((column) => (
                <TableCell align={column.align} key={column.id}>
                  {column.render(row.data)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {table.rows.length === 0 && (
            <TableEmpty colSpan={table.columns.length + 1}>
              No invoices match your search.
              <Button
                onClick={() => {
                  table.setSearch("");
                  search.current?.focus();
                }}
                size="sm"
                variant="raised"
              >
                Clear search
              </Button>
            </TableEmpty>
          )}
        </TableBody>
      </Table>
      <TablePagination {...table.pages} />
    </div>
  );
}
