import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";

const PEOPLE = ["MK", "AO", "JL"];

export default function AvatarGroup() {
  return (
    <div aria-label="Mika, Ada, Jun and 5 others" className="flex -space-x-2" role="img">
      {[...PEOPLE, "+5"].map((initials) => (
        <Avatar className="size-10 ring-2 ring-background" key={initials}>
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      ))}
    </div>
  );
}
