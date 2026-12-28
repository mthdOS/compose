import { Tabs, TabsList, TabsTab } from "@compose/ui/components/tabs";

const SIZES = [
  { size: "sm", label: "Small" },
  { size: "default", label: "Default" },
  { size: "lg", label: "Large" },
] as const;

export default function TabsSizes() {
  return (
    <div className="flex flex-col items-start gap-4">
      {SIZES.map(({ size, label }) => (
        <Tabs defaultValue="files" key={size}>
          <TabsList aria-label={label} size={size} variant="segmented">
            <TabsTab value="files">Files</TabsTab>
            <TabsTab value="history">History</TabsTab>
          </TabsList>
        </Tabs>
      ))}
    </div>
  );
}
