import { Button } from "@compose/ui/components/button";
import { toastManager } from "@compose/ui/components/toast";

const save = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1600));

export default function ToastPromise() {
  return (
    <Button
      onClick={() =>
        void toastManager.promise(save(), {
          loading: "Saving changes",
          success: "Changes saved",
          error: "Unable to save changes",
        })
      }
      variant="raised"
    >
      Save changes
    </Button>
  );
}
