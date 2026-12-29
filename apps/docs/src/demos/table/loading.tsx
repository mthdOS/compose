import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableLoading,
  TableRow,
} from "@compose/ui/components/table";

export default function TableLoadingDemo() {
  return (
    <Table aria-label="Invoices">
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          <TableHead>Client</TableHead>
          <TableHead>Due</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableLoading columns={3} label="Loading invoices" rows={3} />
      </TableBody>
    </Table>
  );
}
