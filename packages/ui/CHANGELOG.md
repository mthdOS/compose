# @compose/ui

## 0.2.0

### Minor Changes

- 0815856: Add a scrollbar that fades when nobody is scrolling, for elements that don't use ScrollArea. Put `data-scrollbar="fade"` on the element and call `trackScrolling()` from `@compose/ui/lib/scrollbar` once when the app starts.

### Patch Changes

- 74f395b: The paper grain adds no layer to the page while `--grain` is 0. In Safari on iPhone, a sticky header at the top of the page now carries its colour behind the clock, where the page used to show through.
- 9556395: Line controls up with the text beside them, and make room for text that wraps.
  
  - A checkbox, radio or switch lines up with the first line of its label.
  - The close button of a Dialog or Drawer is level with the title, and a long title stops before it.
  - Titles of Dialog, Drawer, Alert dialog, Popover and Card have room between their lines.
  - A long title in an Item stops before the actions. The values of Meter and Progress stay on one line. A Sidebar group label and a Toast grow with their text.
  - Card, Frame panels and Dnd cards use `--card`, which is now one step closer to the page than a secondary button or a field, so those show on them.
  - Table follows `--card`, so the rows of its `card` variant and the footer of the default one change with it. In light, both stand out more from the page.
  - The fade at the edges of a scroll mask follows the scroll in production builds.
- 9e661a9: Stop exporting helpers that only their own file used: `CursorGrowIcon`, `selectTriggerIconClassName`, `skeletonShimmerClassName`, `TRANSITION_EASE_OUT`, `SCRUBBER_MIN_PITCH`, `bottomOf` and `useBridged`. Components look and behave as before.
