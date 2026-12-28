import { Checkbox } from "@compose/ui/components/checkbox";
import { CheckboxGroup } from "@compose/ui/components/checkbox-group";
import { Label } from "@compose/ui/components/label";

const TOPICS = [
  { value: "releases", label: "Releases" },
  { value: "incidents", label: "Incidents" },
  { value: "research", label: "Research" },
];

export default function CheckboxGroupDemo() {
  return (
    <CheckboxGroup aria-label="Email topics" defaultValue={["releases", "incidents"]}>
      {TOPICS.map((topic) => (
        <Label key={topic.value}>
          <Checkbox value={topic.value} /> {topic.label}
        </Label>
      ))}
    </CheckboxGroup>
  );
}
