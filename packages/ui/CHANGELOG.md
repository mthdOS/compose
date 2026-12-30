# @compose/ui

## 0.7.1

### Patch Changes

- 8d2859f: Compose Mono now has open chevron arrowheads and square returns in all four directions. The shorter flag on `1` aligns with its foot, `8` has a narrower upper bowl, and `@` has smoother curves. All digits keep their fixed width.

## 0.7.0

### Minor Changes

- ae1856f: The typefaces are redrawn and respaced so their characters fit together. Text set in them may be a little wider or narrower than before.

  - Compose Serif's figures and symbols now have the letters' contrast and serifs; `1` stands on a wider foot, and `x` is balanced.
  - Compose Serif Italic's small letters end in pen strokes instead of the roman's slab feet.
  - Every pair of letters in Sans and Serif is spaced toward what well-made text fonts give it, at every weight and in both styles.
  - Underlines and strikeouts follow the weight when you set `text-decoration-thickness: from-font`.
- ae1856f: Compose Mono has arrows (`→`, `↔`, `⇒` and 21 more) and all 128 box-drawing characters, so file trees, tables and arrows in code no longer fall back to another font. Box lines join from one line to the next at line heights up to 1.6.

### Patch Changes

- Updated dependencies [ae1856f]
  - @compose/symbols@0.5.1

## 0.6.0

### Minor Changes

- 5e94f90: Drawers, and dialogs that sit at the bottom of a phone screen, now reach the top and bottom edges in Safari on iPhone, behind the clock and the toolbar. A drawer's backdrop covers the whole page there, however far it is scrolled.
  
  Dialogs, drawers and the command palette stay above the on-screen keyboard. They fit the room it leaves, and the focused field stays in view. `trackKeyboard` in `lib/keyboard` gives your own fixed boxes the same lengths, `--keyboard-inset` and `--keyboard-top`.
  
  A bottom drawer with a footer no longer leaves room for the home indicator twice.
- 68b2d4e: `Sidebar` has the design of the Compose docs navigation.
  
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
  - `SidebarRail` shows its line on hover only while the sidebar is closed, and no longer has a resize cursor.
  - `variant="inset"` works with `side="right"`.
  - `collapsible="none"` applies `style`, `variant` and `side`, and has an edge line. Add `border-0` to remove the line.
  - The drawer on small screens keeps the `className`, `id` and `aria-label` of the sidebar.
  - The widths are the tokens `--sidebar-width`, `--sidebar-width-icon` and `--sidebar-width-mobile`. `SidebarProvider` no longer sets them inline.
  - `SidebarMenuSkeleton` no longer causes a hydration mismatch.
  - `SidebarMenuButton` has two new looks, `variant="raised"` and `variant="filled"`, which mark the current item with a tile, and a 36px `size="md"`.
  - `collapsible="panel"` keeps a `SidebarStrip` of icons while the `SidebarPanel` beside it closes. The panel is a lighter surface, except with `variant="inset"`, where the page is the raised one.
  - A 20px, 24px or 32px tile at the start of a `SidebarMenuButton`, such as a logo or an avatar, is centered on the icons of the other rows. It no longer moves sideways when the sidebar closes to icons.
  - `SidebarTrigger` shows `SidebarLeftHiddenIcon` while the sidebar is closed. When the sidebar holds the trigger, `SidebarPageTrigger` shows another on the page while it is closed, and the button glides between the two places.
  - `SidebarMenuDot` marks an item that has something new. Two `SidebarGroupAction`s in a group sit side by side.
  - `Drawer` with `position="left"` or `"right"` stays on that side of the screen in right-to-left pages. It used to slide in from one side and rest on the other. To mirror it, swap `position`; `Sidebar` does this for you.
- 67cc473: `Sidebar` now works as the frame of a whole page.
  
  - It stays in view while the page scrolls. It is fixed to the window, so it no longer scrolls or clips with a box around it. For a sidebar inside a box, use `collapsible="none"`.
  - It slides open and shut in 200ms, and at once when motion is off.
  - Tab and screen readers skip the links of a sidebar that has slid away.
  - A saved closed state now applies on static and server-rendered pages, and the first press of the trigger opens it. To avoid the change after loading, read the `sidebar_state` cookie on the server and pass it as `defaultOpen`.
  - On a right-to-left page, the sidebar mirrors, and closing it no longer leaves it over the content.
  - `SidebarTrigger` has `aria-expanded`.
  - With `variant="inset"`, the page has a border, so it shows in the light base theme. With `variant="floating"` on the right, the gap is on the outer edge.
- 60045a7: `Table` can sort, search, filter, select, hide columns and have pages.
  
  - `useTable` holds the state and works out the rows. It is exported from `components/table` and needs no table library.
  - `TableHead` takes `sort` and `onSort`, which make it a button, and `TableHead` and `TableCell` take `align`: `start`, `center` or `end`. The HTML `align` values no longer pass through.
  - `TableSelectHead`, `TableSelectCell`, `TableEmpty`, `TableLoading` and `TablePagination` are new.
  - `Table` takes `stickyHeader`, `scroll` and `containerClassName`.
  - `TableRow` takes `selected`, which fills the row.
  - Rows are 40px tall, from 34px, so wrapped text has room between its lines.
  - A checkbox in a cell has the same space on both sides, so its target no longer runs into the next column. The ones in `TableSelectHead` and `TableSelectCell` have a drawn edge.
  - Headers start at the right in right-to-left text, and fills come from the shade tokens.
  - Lines are drawn on the cells instead of the rows, and are 1px. A border class on `TableRow` no longer has an effect: put it on the cells.
- 782bce3: Stop a textarea from growing without end.
  
  - `Textarea` grows up to `--textarea-height-max`, 15rem or half the screen if that is less, and then its text scrolls. The resize handle stops there too.
  - A height class such as `max-h-40` on `Textarea` now sets another limit. Before, the text ran past it.
  - In a flex column with a limited height, a textarea shrinks to leave room for what is beside it.
  - `InputGroup` with a textarea has the same limit, takes a height class the same way, and keeps its addons in view.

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
