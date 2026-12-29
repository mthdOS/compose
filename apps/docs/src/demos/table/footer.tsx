import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@compose/ui/components/table";

export default function TableWithFooter() {
  return (
    <Table aria-label="Prices">
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead align="end">Price</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Desk</TableCell>
          <TableCell align="end">€420.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Lamp</TableCell>
          <TableCell align="end">€85.00</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
          <TableCell align="end">€505.00</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
