import { Button } from "@compose/ui/components/button";
import { ToastProvider, toastManager } from "@compose/ui/components/toast";

export default function ToastDemo() {
  return (
    <ToastProvider position="bottom-center">
      <Button onClick={() => toastManager.add({ title: "Draft published", type: "success" })}>
        Publish draft
      </Button>
    </ToastProvider>
  );
}
