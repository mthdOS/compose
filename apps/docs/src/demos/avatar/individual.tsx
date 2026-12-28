import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";

export default function AvatarDemo() {
  return (
    <div className="flex items-center gap-3">
      <Avatar className="size-10">
        <AvatarFallback>MK</AvatarFallback>
      </Avatar>
      <span className="text-sm">Mika Kovač</span>
    </div>
  );
}
