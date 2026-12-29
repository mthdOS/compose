import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@compose/ui/components/table";

const DAYS = Array.from({ length: 14 }, (_, index) => ({
  day: `${index + 1} Jan`,
  visits: 180 + ((index * 37) % 90),
}));

export default function TableSticky() {
  return (
    <Table aria-label="Visits in January" containerClassName="max-h-64" stickyHeader>
      <TableHeader>
        <TableRow>
          <TableHead>Day</TableHead>
          <TableHead align="end">Visits</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {DAYS.map(({ day, visits }) => (
          <TableRow key={day}>
            <TableCell>{day}</TableCell>
            <TableCell align="end">{visits}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
