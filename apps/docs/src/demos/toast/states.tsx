import { Button } from "@compose/ui/components/button";
import { toastManager } from "@compose/ui/components/toast";

const STATES = [
  { label: "Plain", toast: { title: "Link copied" } },
  { label: "Info", toast: { title: "Waiting for approval", type: "info" } },
  { label: "Success", toast: { title: "Changes saved", type: "success" } },
  { label: "Warning", toast: { title: "Session ends soon", type: "warning" } },
  { label: "Error", toast: { title: "Unable to save changes", type: "error" } },
  { label: "Loading", toast: { title: "Saving changes", type: "loading" } },
];

export default function ToastStates() {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {STATES.map(({ label, toast }) => (
        <Button key={label} onClick={() => toastManager.add(toast)} variant="raised">
          {label}
        </Button>
      ))}
    </div>
  );
}
