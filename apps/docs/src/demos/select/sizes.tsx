import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@compose/ui/components/select";

const SIZES = [
  { value: "sm", label: "Small" },
  { value: "default", label: "Default" },
  { value: "lg", label: "Large" },
] as const;

export default function SelectSizes() {
  return (
    <div className="flex w-full max-w-64 flex-col gap-3">
      {SIZES.map((size) => (
        <Select defaultValue={size.value} items={SIZES} key={size.value}>
          <SelectTrigger aria-label={size.label} size={size.value}>
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            {SIZES.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      ))}
    </div>
  );
}
