import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@compose/ui/components/select";

const REGIONS = [
  { value: "fra", label: "Frankfurt" },
  { value: "iad", label: "Washington" },
  { value: "nrt", label: "Tokyo" },
];

export default function SelectDemo() {
  return (
    <div className="w-full max-w-64">
      <Select defaultValue="fra" items={REGIONS}>
        <SelectTrigger aria-label="Region">
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          {REGIONS.map((region) => (
            <SelectItem key={region.value} value={region.value}>
              {region.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
}
