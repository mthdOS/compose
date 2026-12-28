import { Input } from "@compose/ui/components/input";
import { Label } from "@compose/ui/components/label";

export default function InputDemo() {
  return (
    <div className="flex w-full max-w-72 flex-col gap-2">
      <Label htmlFor="work-email">Work email</Label>
      <Input autoComplete="email" id="work-email" placeholder="name@example.com" type="email" />
    </div>
  );
}
