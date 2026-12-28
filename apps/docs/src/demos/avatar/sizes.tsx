import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";

const SIZES = ["size-6 text-2xs", "size-8 text-xs", "size-10 text-sm", "size-12 text-base"];

export default function AvatarSizes() {
  return (
    <div className="flex items-center gap-4">
      {SIZES.map((size) => (
        <Avatar className={size} key={size}>
          <AvatarFallback>MK</AvatarFallback>
        </Avatar>
      ))}
    </div>
  );
}
