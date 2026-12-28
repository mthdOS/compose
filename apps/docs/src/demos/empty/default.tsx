import { FolderIcon } from "@compose/symbols/unicode";
import { Button } from "@compose/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@compose/ui/components/empty";

export default function EmptyDemo() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderIcon />
        </EmptyMedia>
        <EmptyTitle>No projects yet</EmptyTitle>
        <EmptyDescription>A project keeps its tasks and files together.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button>Create a project</Button>
      </EmptyContent>
    </Empty>
  );
}
