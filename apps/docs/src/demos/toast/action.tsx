import { Button } from "@compose/ui/components/button";
import { toastManager } from "@compose/ui/components/toast";

export default function ToastAction() {
  return (
    <Button
      onClick={() =>
        toastManager.add({
          title: "Project archived",
          timeout: 10_000,
          actionProps: {
            children: "Undo",
            onClick: () => toastManager.add({ title: "Project restored" }),
          },
        })
      }
      variant="raised"
    >
      Archive project
    </Button>
  );
}
