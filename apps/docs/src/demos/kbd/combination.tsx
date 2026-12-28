import { Kbd, KbdGroup } from "@compose/ui/components/kbd";

export default function KbdDemo() {
  return (
    <p className="flex items-center gap-2 text-sm">
      Open search
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </p>
  );
}
