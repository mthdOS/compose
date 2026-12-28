import { Button } from "@compose/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@compose/ui/components/dialog";

export default function DialogBare() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="raised" />}>Publish page</DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>Publish this page?</DialogTitle>
          <DialogDescription>Anyone with the link can read it.</DialogDescription>
        </DialogHeader>
        <DialogFooter variant="bare">
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <DialogClose render={<Button />}>Publish page</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
