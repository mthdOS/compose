import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSearch,
} from "@compose/ui/components/command";

export default function CommandDemo() {
  return (
    <Command className="w-full max-w-96" label="Go to a page" size="compact">
      <CommandSearch placeholder="Search pages" />
      <CommandList>
        <CommandEmpty>No page matches.</CommandEmpty>
        <CommandGroup heading="Go to">
          <CommandItem>Inbox</CommandItem>
          <CommandItem>Invoices</CommandItem>
          <CommandItem>Settings</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
