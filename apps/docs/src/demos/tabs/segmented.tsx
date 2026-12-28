import { Tabs, TabsList, TabsTab } from "@compose/ui/components/tabs";

export default function TabsSegmented() {
  return (
    <Tabs defaultValue="list">
      <TabsList aria-label="View" variant="segmented">
        <TabsTab value="list">List</TabsTab>
        <TabsTab value="board">Board</TabsTab>
        <TabsTab value="timeline">Timeline</TabsTab>
      </TabsList>
    </Tabs>
  );
}
