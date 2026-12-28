import { ToggleGroup, ToggleGroupItem } from "@compose/ui/components/toggle-group";

export default function ToggleGroupSingle() {
  return (
    <ToggleGroup aria-label="Calendar range" defaultValue={["week"]}>
      <ToggleGroupItem value="day">Day</ToggleGroupItem>
      <ToggleGroupItem value="week">Week</ToggleGroupItem>
      <ToggleGroupItem value="month">Month</ToggleGroupItem>
    </ToggleGroup>
  );
}
