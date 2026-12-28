---
"@compose/ui": patch
---

Fix interactions that went wrong when a second thing happened midway:

- An anchored toast with a `groupKey` shows again after the last one in its group has closed, and a group never has two toasts.
- When a `Dnd` grid changes its number of columns, an item held by the keyboard goes back to its own cell instead of being dropped outside the grid.
- `useScrubberScroll` keeps an end item chosen when the scroller can't centre it.
- Only the main mouse button stretches the `Slider` handle past its end.
- Holding one scrollbar no longer keeps another `data-scrollbar="fade"` scrollbar visible.
