import { Toggle } from "@compose/ui/components/toggle";

export default function ToggleStates() {
  return (
    <div className="flex flex-wrap gap-3">
      <Toggle variant="outline">Off</Toggle>
      <Toggle defaultPressed variant="outline">
        On
      </Toggle>
      <Toggle disabled variant="outline">
        Disabled
      </Toggle>
    </div>
  );
}
