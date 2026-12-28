import { Separator } from "@compose/ui/components/separator";

export default function SeparatorHorizontal() {
  return (
    <div className="flex w-full max-w-72 flex-col gap-3 text-sm">
      Account
      <Separator />
      Billing
    </div>
  );
}
