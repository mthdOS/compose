import {
  Command,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogPrimitive,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSearch,
} from "@compose/ui/components/command";
import { navigate } from "astro:transitions/client";
import { useEffect, useState } from "react";
import type { Group } from "@/lib/pages";

/** Opens from ⌘K, Ctrl K, or any element marked `data-search`. */
export function Search({ groups }: { groups: Group[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-search]")) setOpen(true);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <CommandDialog onOpenChange={setOpen} open={open}>
      <CommandDialogPopup>
        <CommandDialogPrimitive.Title className="sr-only">
          Search the docs
        </CommandDialogPrimitive.Title>
        <Command label="Search the docs" loop size="compact">
          <CommandSearch enterKeyHint="go" placeholder="Button, colour, headings" />
          <CommandList>
            <CommandEmpty>No page matches. Try a component’s name.</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup heading={group.title} key={group.title}>
                {group.links.map((link) => (
                  <CommandItem
                    key={link.href}
                    onSelect={() => {
                      setOpen(false);
                      void navigate(link.href);
                    }}
                    value={link.title}
                  >
                    {link.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  );
}
