import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";
import { Badge } from "@compose/ui/components/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@compose/ui/components/item";
import { Phone, Stage } from "../kit";
import { composeLook, type SceneProps } from "../look";

const ROWS = [
  { from: "Sasha Okafor", subject: "The slow web, again", note: "10 min" },
  { from: "Marginalia", subject: "Notes on typeface for long reads", note: "8 min" },
  { from: "Field Notes", subject: "What a good empty state says", note: "5 min" },
  { from: "Ines Marlow", subject: "Why paper still wins", note: "6 min" },
  { from: "The Weekly Dispatch", subject: "Issue 214: tools that disappear", note: "12 min" },
  { from: "Common Room", subject: "A short history of the margin note", note: "9 min" },
  { from: "Pilcrow", subject: "Setting type for small screens", note: "7 min" },
  { from: "Sasha Okafor", subject: "Reading less, remembering more", note: "4 min" },
  { from: "Field Notes", subject: "Empty states that teach", note: "5 min" },
  { from: "Marginalia", subject: "On ragged right", note: "3 min" },
] as const;

/** The same list on a phone: rows keep their full height and the screen is the whole surface. */
export function Inbox({ dark }: SceneProps) {
  return (
    <Stage height={620} theme={dark ? "dark" : "light"} tokens={composeLook} width={340}>
      {() => (
        <Phone dark={dark} width={300}>
          <div className="ss-host flex h-full flex-col bg-background pt-12">
            <div className="flex items-baseline justify-between px-4 pb-3">
              <h2 className="font-semibold text-xl">Inbox</h2>
              <Badge variant="outline">5 unread</Badge>
            </div>
            <div className="flex flex-col">
              {ROWS.map((row, index) => (
                <Item key={row.subject} selected={index === 0}>
                  <ItemMedia>
                    <Avatar>
                      <AvatarFallback>{row.from.slice(0, 2)}</AvatarFallback>
                    </Avatar>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{row.subject}</ItemTitle>
                    <ItemDescription>{row.from}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <span className="text-muted-foreground text-sm">{row.note}</span>
                  </ItemActions>
                </Item>
              ))}
            </div>
          </div>
        </Phone>
      )}
    </Stage>
  );
}
