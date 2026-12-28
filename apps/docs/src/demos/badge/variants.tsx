import { Badge } from "@compose/ui/components/badge";

export default function BadgeDemo() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Badge>New</Badge>
      <Badge variant="success">Paid</Badge>
      <Badge variant="warning">Due soon</Badge>
      <Badge variant="error">Overdue</Badge>
      <Badge variant="outline">Draft</Badge>
    </div>
  );
}
