import { Tabs, TabsList, TabsTab } from "@compose/ui/components/tabs";

export default function TabsUnderline() {
  return (
    <Tabs defaultValue="overview">
      <TabsList aria-label="Project" variant="underline">
        <TabsTab value="overview">Overview</TabsTab>
        <TabsTab value="activity">Activity</TabsTab>
        <TabsTab value="settings">Settings</TabsTab>
      </TabsList>
    </Tabs>
  );
}
