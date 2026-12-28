---
"@compose/ui": patch
---

Line controls up with the text beside them, and make room for text that wraps.

- A checkbox, radio or switch lines up with the first line of its label.
- The close button of a Dialog or Drawer is level with the title, and a long title stops before it.
- Titles of Dialog, Drawer, Alert dialog, Popover and Card have room between their lines.
- A long title in an Item stops before the actions. The values of Meter and Progress stay on one line. A Sidebar group label and a Toast grow with their text.
- Card, Frame panels and Dnd cards use `--card`, which is now one step closer to the page than a secondary button or a field, so those show on them.
- The fade at the edges of a scroll mask follows the scroll in production builds.
