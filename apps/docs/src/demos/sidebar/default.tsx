import { InboxIcon, SettingsGear1Icon, UserIcon } from "@compose/symbols";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@compose/ui/components/sidebar";

const LINKS = [
  { title: "Inbox", icon: InboxIcon },
  { title: "People", icon: UserIcon },
  { title: "Settings", icon: SettingsGear1Icon },
];

export default function SidebarDemo() {
  return (
    <SidebarProvider className="min-h-0 w-64 border">
      <Sidebar collapsible="none">
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarMenu>
              {LINKS.map(({ title, icon: Icon }) => (
                <SidebarMenuItem key={title}>
                  <SidebarMenuButton isActive={title === "Inbox"}>
                    <Icon /> {title}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  );
}
