import { Tabs, TabsList, TabsPanel, TabsTab } from "@compose/ui/components/tabs";

export default function TabsDemo() {
  return (
    <Tabs className="w-full max-w-80" defaultValue="activity">
      <TabsList aria-label="Project">
        <TabsTab value="activity">Activity</TabsTab>
        <TabsTab value="files">Files</TabsTab>
      </TabsList>
      <TabsPanel className="text-meta text-muted-foreground" value="activity">
        Mika renamed the project an hour ago.
      </TabsPanel>
      <TabsPanel className="text-meta text-muted-foreground" value="files">
        3 files, 12 MB in total.
      </TabsPanel>
    </Tabs>
  );
}
