import { Button, ButtonGroup } from "@compose/ui/components/button";

export default function ButtonGroups() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <ButtonGroup aria-label="Range">
        <Button variant="raised">Day</Button>
        <Button variant="raised">Week</Button>
        <Button variant="raised">Month</Button>
      </ButtonGroup>
      <ButtonGroup aria-label="Zoom" variant="split">
        <Button variant="secondary">Zoom in</Button>
        <Button variant="secondary">Zoom out</Button>
      </ButtonGroup>
    </div>
  );
}
