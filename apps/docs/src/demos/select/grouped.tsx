import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@compose/ui/components/select";

const GROUPS = [
  { label: "Europe", cities: ["Amsterdam", "Berlin", "Lisbon"] },
  { label: "Asia", cities: ["Seoul", "Singapore", "Tokyo"] },
];

export default function SelectGrouped() {
  return (
    <div className="w-full max-w-64">
      <Select defaultValue="Lisbon">
        <SelectTrigger aria-label="City">
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          {GROUPS.map((group) => (
            <SelectGroup key={group.label}>
              <SelectGroupLabel>{group.label}</SelectGroupLabel>
              {group.cities.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
}
