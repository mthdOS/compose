import { Button } from "@compose/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@compose/ui/components/dialog";
import { Input } from "@compose/ui/components/input";

export default function DialogDemo() {
  return (
    <Dialog>
      <DialogTrigger render={<Button />}>Rename project</DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
          <DialogDescription>Links to the project keep working.</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Input aria-label="Project name" defaultValue="Spring launch" />
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <DialogClose render={<Button />}>Rename project</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
