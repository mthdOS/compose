import { Button } from "@compose/ui/components/button";
import { Input } from "@compose/ui/components/input";
import { Label } from "@compose/ui/components/label";
import { Switch } from "@compose/ui/components/switch";

export default function InputFocus() {
  return (
    <div className="flex w-full max-w-72 flex-col items-start gap-4">
      <div className="flex w-full flex-col gap-2">
        <Label htmlFor="focus-email">Email</Label>
        <Input autoComplete="email" id="focus-email" placeholder="name@example.com" type="email" />
      </div>
      <Label>
        <Switch /> Include product news
      </Label>
      <Button>Subscribe</Button>
    </div>
  );
}
