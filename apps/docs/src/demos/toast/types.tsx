import { Button } from "@compose/ui/components/button";
import { ToastProvider, toastManager } from "@compose/ui/components/toast";

const TOASTS = [
  { label: "Plain", toast: { title: "Link copied" } },
  { label: "Success", toast: { title: "Changes saved", type: "success" } },
  { label: "Error", toast: { title: "Unable to save changes", type: "error" } },
  { label: "Warning", toast: { title: "Session ends soon", type: "warning" } },
  { label: "Info", toast: { title: "Waiting for approval", type: "info" } },
];

/** Render `ToastProvider` once, around the app. Any module can then call `toastManager`. */
export default function ToastTypes() {
  return (
    <ToastProvider position="bottom-center">
      <div className="flex flex-wrap gap-3">
        {TOASTS.map(({ label, toast }) => (
          <Button key={label} onClick={() => toastManager.add(toast)} variant="raised">
            {label}
          </Button>
        ))}
      </div>
    </ToastProvider>
  );
}
