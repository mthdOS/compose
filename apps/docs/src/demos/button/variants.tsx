import { Button } from "@compose/ui/components/button";

export default function ButtonVariants() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button>Default</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="soft">Soft</Button>
      <Button variant="raised">Raised</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="ghost-muted">Ghost muted</Button>
      <Button variant="link">Link</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="destructive-raised">Destructive raised</Button>
      <Button variant="destructive-flat">Destructive flat</Button>
    </div>
  );
}
