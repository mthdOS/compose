import { Kbd } from "@compose/ui/components/kbd";

export default function KbdSingle() {
  return (
    <div className="flex items-center gap-3">
      <Kbd>⌘</Kbd>
      <Kbd>Shift</Kbd>
      <Kbd>Esc</Kbd>
      <Kbd>Enter</Kbd>
    </div>
  );
}
