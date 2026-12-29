# @compose/ui

## 0.5.0

### Minor Changes

- 911ae7a: A toast that gets a new message comes to the front of the stack, so its text and action are no longer hidden behind newer toasts.
  
  Toasts now close by type: success after 2 seconds, other messages after 4, and any message with an action after 5. Set `timeout` on a toast or on `ToastProvider` to choose your own.
  
  The stack sits tighter, and toasts leave past the screen edge they came from. `toastManager.promise` can leave out `success` or `error` to close the toast on that result.

### Patch Changes

- Updated dependencies [deaefba]
  - @compose/symbols@2.1.0

## 0.4.0

### Minor Changes

- 227646c: Components draw their icons as characters of the Compose Symbols font, so an icon's lines are as heavy as the text beside it.
  
  - `styles.css` and `globals.css` load the font: 169 KB, only on a page that shows an icon. If you load the typefaces yourself, add `fonts/css/symbols.css`.
  - `--icon-weight` sets the weight of the icons that don't follow the text, such as the checkmark in a Checkbox.
  - A Toast with the type `warning` shows a triangle, so it no longer looks like an error in another colour. A loading Toast spins the same ring as Spinner.

### Patch Changes

- Updated dependencies [4f48fb1]
  - @compose/symbols@2.0.0

## 0.3.1

### Patch Changes

- 4c6bc10: Fix interactions that went wrong when a second thing happened midway:
  
  - An anchored toast with a `groupKey` shows again after the last one in its group has closed, and a group never has two toasts.
  - When a `Dnd` grid changes its number of columns, an item held by the keyboard goes back to its own cell instead of being dropped outside the grid.
  - `useScrubberScroll` keeps an end item chosen when the scroller can't centre it.
  - Only the main mouse button stretches the `Slider` handle past its end.
  - Holding one scrollbar no longer keeps another `data-scrollbar="fade"` scrollbar visible.

## 0.3.0

### Minor Changes

- 751d24e: A switch's thumb now shows on its track in every theme and flavour. It is grey while the switch is off and `--primary-foreground` while it is on. The `--thumb` token is gone: set `--muted-foreground` or `--primary-foreground` instead, or style `[data-slot="switch-thumb"]`. In high contrast mode, the switch in a menu item now shows its state too.

### Patch Changes

- b3ccd01: `size` on `TabsList` now changes pill tabs, which were always the default size. A `ToggleGroup` with `orientation="vertical"` is now a column in the default variant, as it was in `outline`.
- 2678ba7: Reduced motion and `data-motion="still"` now make every flavour instant. Before, `studio` kept its own durations, and so did any flavour set on an element inside the page.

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
