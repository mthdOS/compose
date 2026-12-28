import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@compose/ui/components/table";

const INVOICES = [
  { id: "INV-2041", due: "12 Jan", total: "€1,280.00" },
  { id: "INV-2040", due: "3 Jan", total: "€960.00" },
  { id: "INV-2039", due: "28 Dec", total: "€2,415.50" },
];

export default function TableDemo() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          <TableHead>Due</TableHead>
          <TableHead className="text-end">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {INVOICES.map((invoice) => (
          <TableRow key={invoice.id}>
            <TableCell>{invoice.id}</TableCell>
            <TableCell>{invoice.due}</TableCell>
            <TableCell className="text-end tabular-nums">{invoice.total}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
