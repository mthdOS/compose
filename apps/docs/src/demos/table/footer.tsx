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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead className="text-end">Price</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Desk</TableCell>
          <TableCell className="text-end tabular-nums">€420.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Lamp</TableCell>
          <TableCell className="text-end tabular-nums">€85.00</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
          <TableCell className="text-end tabular-nums">€505.00</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
