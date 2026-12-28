import { Badge } from "@compose/ui/components/badge";

export default function BadgeSizes() {
  return (
    <div className="flex items-center gap-3">
      <Badge size="sm">Small</Badge>
      <Badge>Default</Badge>
      <Badge size="lg">Large</Badge>
    </div>
  );
}
