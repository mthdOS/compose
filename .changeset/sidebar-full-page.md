---
"@compose/ui": minor
---

`Sidebar` now works as the frame of a whole page.

- It stays in view while the page scrolls. It is fixed to the window, so it no longer scrolls or clips with a box around it. For a sidebar inside a box, use `collapsible="none"`.
- It slides open and shut in 200ms, and at once when motion is off.
- Tab and screen readers skip the links of a sidebar that has slid away.
- A saved closed state now applies on static and server-rendered pages, and the first press of the trigger opens it. To avoid the change after loading, read the `sidebar_state` cookie on the server and pass it as `defaultOpen`.
- On a right-to-left page, the sidebar mirrors, and closing it no longer leaves it over the content.
- `SidebarTrigger` has `aria-expanded`.
- With `variant="inset"`, the page has a border, so it shows in the light base theme. With `variant="floating"` on the right, the gap is on the outer edge.
