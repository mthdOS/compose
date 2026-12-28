import { Input } from "@compose/ui/components/input";

export default function InputSizes() {
  return (
    <div className="flex w-full max-w-72 flex-col gap-3">
      <Input aria-label="Small" placeholder="Small" size="sm" />
      <Input aria-label="Default" placeholder="Default" />
      <Input aria-label="Large" placeholder="Large" size="lg" />
    </div>
  );
}
