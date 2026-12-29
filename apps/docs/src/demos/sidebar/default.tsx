import { InboxIcon, SettingsIcon, UserIcon } from "@compose/symbols/unicode";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@compose/ui/components/sidebar";
import { useState } from "react";

const PAGES = [
  { title: "Inbox", icon: InboxIcon },
  { title: "People", icon: UserIcon },
  { title: "Settings", icon: SettingsIcon },
];

export default function SidebarDemo() {
  const [current, setCurrent] = useState("Inbox");
  return (
    <Sidebar className="h-auto w-64 border py-2" collapsible="none">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {PAGES.map(({ title, icon: Icon }) => (
              <SidebarMenuItem key={title}>
                <SidebarMenuButton isActive={title === current} onClick={() => setCurrent(title)}>
                  <Icon /> {title}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
