# @compose/symbols

## 0.5.1

### Patch Changes

- ae1856f: Compose Symbols follows the updated stroke width of Compose Sans above weight 400. The stroke at weight 950 is now 187 units wide, down from 191.

## 0.5.0

On npm as `@mthd/symbols`: 693 line icons and 142 filled ones, one for each need, all drawn with the same pen on the same grid.

This version replaces 2.0.0 and 2.1.0, whose numbers were carried over from [Blode Icons](https://github.com/mblode/icons), the set that Compose Symbols started from. The icons, names and characters are those of 2.1.0. A range such as `^2.0.0` doesn't reach this version, so change it to `^0.5.0`.

### The set

- **Icons have characters.** The new Compose Symbols font has every icon, and `/codepoints` gives the number of each. They work in any text set in Compose Sans, Serif or Mono, and follow its weight.
- **Components that draw the characters.** `/unicode` has every icon under the same name. Set `weight`, or let it follow the text.
- **Fewer icons.** Duplicates, brand logos and pictures that no product uses are gone. Take logos from [svgl.app](https://svgl.app).
- **Shorter names, with no size, weight or version in them.** `arrow-rotate-counter-clockwise` is `rotate-left`, `checkmark-1` is `checkmark`, and `cross-large` is `cross`.
- **Every line follows `strokeWidth`.** Bare waves, such as `wifi` and `rss-feed`, stay a little heavier than the rest, so they look the same weight.
- **634 Lucide names** work, up from 579. Some point to a better match, and `History` is no longer a plain clock.

### The drawings

- **Points.** Every icon is made of straight lines and arcs of circles that meet exactly. There are no leftover points, kinks, lines a little off their axis, or ends that stop short of the line they meet. `bun run validate` now checks this.
- **Families.** The same part is the same drawing everywhere: one arrowhead, one person, one folded corner, one shield, one pencil, one settings nut.
- **Pages.** An icon that Pages shows keeps the drawing it has there. `settings-gear` is now a nut with six straight sides, and `toggle`, `checklist` and `reorder` are drawn as Pages has them.
- **Not in 2.0.0:** `compass-pointer` (Explore) and `robot-head` (Personalization), and filled forms of `compass-pointer`, `file-import`, `file-export` and `square-pencil`.

### Coming from Blode Icons

If you import an icon that is gone, the build fails. `packages/symbols/icons-data/_successors.json` has the replacement for each of the old names. The common ones:

| Before                                                        | After                                |
| ------------------------------------------------------------- | ------------------------------------ |
| `CopySimpleIcon`, `SquareBehindSquare1Icon`                   | `CopyIcon`                           |
| `SettingsGear1Icon`, `SettingsGear2Icon`                      | `SettingsGearIcon` or `SettingsIcon` |
| `ExclamationCircleIcon`                                       | `CircleAlertIcon`                    |
| `ExclamationTriangleIcon`                                     | `TriangleAlertIcon`                  |
| `LoadingCircleFilledIcon`                                     | `LoadingCircleIcon`                  |
| `Checkmark1Icon`, `Checkmark2Icon`                            | `CheckmarkIcon` or `CheckIcon`       |
| `CrossLargeIcon`, `CrossMediumIcon`, `CrossSmallIcon`         | `CrossIcon` or `XIcon`               |
| `PlusLargeIcon`, `PlusMediumIcon`, `PlusSmallIcon`            | `PlusIcon`                           |
| `CodeLargeIcon`, and `CodeIcon` in a box                      | `CodeIcon`                           |
| `ShareOsIcon`, and `ShareIcon` with three dots                | `ShareIcon`, `ShareNodesIcon`        |
| `ArrowRotateClockwiseIcon`, `ArrowRotateCounterClockwiseIcon` | `RotateRightIcon`, `RotateLeftIcon`  |
| `Newspaper1Icon`, which drew a book                           | `BookOpenIcon`                       |
| `HistoryFilledIcon`                                           | `HistoryIcon`                        |
