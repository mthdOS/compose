---
"@compose/ui": minor
---

`Sidebar` has the design of the Compose docs navigation.

- A line beside the current item replaces its filled background, and slides when another item becomes current. `variant="outline"` and `variant="secondary"` keep their fills.
- Items are 28px tall with no gap between them, and 44px in the drawer on small screens. A long name wraps instead of being cut off. To cut it off with an ellipsis, wrap it in a `span`.
- `SidebarContent` fades at each end that has more to scroll to, and scrolls to the current item. It takes `render`, so it can be the `nav`. Its scrollbar shows while it is in use if the app calls `trackScrolling`.
- A sidebar with `collapsible="none"` needs no `SidebarProvider`.
- Icons are 16px. They were 24px.
- `SidebarSeparator` no longer runs past the edge of the sidebar.
- `isActive` sets `aria-current="page"` on links. An `aria-current` you pass still wins.
- In a sidebar closed to icons, an item with sub-items opens them beside it on hover, on tap or with the right arrow key, and shows the line when one of them is current. Icons keep their height as the sidebar closes.
- A name cut off by an ellipsis shows in full in a tooltip. On touch screens it wraps.
- Badges and actions no longer cover long names or each other, and stay level with their row at every size. Actions are 24px, with a 44px target on touch screens. `showOnHover` actions stay visible on touch screens and while their menu is open.
- Rows are 44px on every touch screen, not only in the drawer.
- ⌘B and Ctrl+B do nothing while someone is typing. `SidebarProvider` takes `shortcut` to change the key or turn it off.
- Closing a sidebar that has focus moves focus to the trigger.
- `variant="inset"` works with `side="right"`.
- `collapsible="none"` applies `style`, `variant` and `side`, and has an edge line. Add `border-0` to remove the line.
- The drawer on small screens keeps the `className`, `id` and `aria-label` of the sidebar.
- The widths are the tokens `--sidebar-width`, `--sidebar-width-icon` and `--sidebar-width-mobile`. `SidebarProvider` no longer sets them inline.
- `SidebarMenuSkeleton` no longer causes a hydration mismatch.
- `Drawer` with `position="left"` or `"right"` stays on that side of the screen in right-to-left pages. It used to slide in from one side and rest on the other. To mirror it, swap `position`; `Sidebar` does this for you.
