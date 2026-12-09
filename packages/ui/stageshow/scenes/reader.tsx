import { Avatar, AvatarFallback } from "@compose/ui/components/avatar";
import { Badge } from "@compose/ui/components/badge";
import { Button } from "@compose/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@compose/ui/components/item";
import { Tabs, TabsList, TabsTab } from "@compose/ui/components/tabs";
import { Stage, Window } from "../kit";
import { composeLook, type SceneProps } from "../look";

const NAV = ["Inbox", "Starred", "Archive", "Highlights"] as const;

const ROWS = [
  {
    from: "Sasha Okafor",
    subject: "The slow web, again",
    note: "Ten minutes",
    tag: "Essay",
    unread: true,
  },
  {
    from: "Marginalia",
    subject: "Notes on typeface for long reads",
    note: "Eight minutes",
    tag: "Design",
    unread: true,
  },
  {
    from: "Field Notes",
    subject: "What a good empty state says",
    note: "Five minutes",
    tag: "Product",
    unread: false,
  },
  {
    from: "The Weekly Dispatch",
    subject: "Issue 214: tools that disappear",
    note: "Twelve minutes",
    tag: "News",
    unread: false,
  },
  {
    from: "Ines Marlow",
    subject: "Why paper still wins at reading",
    note: "Six minutes",
    tag: "Essay",
    unread: false,
  },
  {
    from: "Common Room",
    subject: "A short history of the margin note",
    note: "Nine minutes",
    tag: "History",
    unread: false,
  },
  {
    from: "Pilcrow",
    subject: "Setting type for small screens",
    note: "Seven minutes",
    tag: "Design",
    unread: false,
  },
  {
    from: "Sasha Okafor",
    subject: "Reading less, remembering more",
    note: "Four minutes",
    tag: "Essay",
    unread: false,
  },
] as const;

const initials = (name: string): string =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");

/** A reading inbox: a sidebar window around a Tabs bar and a list of Items, one selected. */
export function Reader({ dark }: SceneProps) {
  return (
    <Stage width={960} height={520} theme={dark ? "dark" : "light"} tokens={composeLook}>
      {() => (
        <Window
          className="scene-window"
          title="Inbox"
          sidebarWidth={200}
          sidebar={
            <nav className="ss-host flex flex-col gap-0.5 px-2 pt-12">
              {NAV.map((label, index) => (
                <Button
                  className="justify-start"
                  key={label}
                  size="sm"
                  variant={index === 0 ? "raised" : "ghost"}
                >
                  {label}
                </Button>
              ))}
            </nav>
          }
          toolbar={
            <span className="ss-host">
              <Button size="sm">Add feed</Button>
            </span>
          }
        >
          <div className="ss-host flex h-full flex-col gap-3 bg-card pt-3">
            <div className="px-4">
              <Tabs defaultValue="unread">
                <TabsList>
                  <TabsTab value="unread">Unread</TabsTab>
                  <TabsTab value="all">All</TabsTab>
                  <TabsTab value="starred">Starred</TabsTab>
                </TabsList>
              </Tabs>
            </div>
            <div className="flex flex-col">
              {ROWS.map((row, index) => (
                <Item key={row.subject} selected={index === 1} size="default">
                  <ItemMedia>
                    <Avatar>
                      <AvatarFallback>{initials(row.from)}</AvatarFallback>
                    </Avatar>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{row.subject}</ItemTitle>
                    <ItemDescription>
                      {row.from} · {row.note}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {row.unread ? <Badge>New</Badge> : null}
                    <Badge variant="outline">{row.tag}</Badge>
                  </ItemActions>
                </Item>
              ))}
            </div>
          </div>
        </Window>
      )}
    </Stage>
  );
}
