import { Favicon } from "@compose/ui/components/favicon";

export default function FaviconDemo() {
  return (
    <div className="flex items-center gap-4">
      <Favicon className="size-8" src="/favicon.svg" title="Compose" />
      <Favicon className="size-8 bg-muted" fallback="M" title="Method Computer" />
    </div>
  );
}
