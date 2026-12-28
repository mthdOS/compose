---
"@compose/symbols": major
---

The first version on npm, as `@mthd/symbols`. The set is now 691 line icons and 138 filled ones, one for each need, all drawn with the same pen on the same grid.

- **Icons have characters.** The new Compose Symbols font has every icon, and `/codepoints` gives the number of each. They work in any text set in Compose Sans, Serif or Mono, and follow its weight.
- **Components that draw the characters.** `/unicode` has every icon under the same name. Set `weight`, or let it follow the text.
- **Fewer icons.** Duplicates, brand logos and pictures that no product uses are gone. Take logos from [svgl.app](https://svgl.app).
- **Shorter names, with no size, weight or version in them.** `arrow-rotate-counter-clockwise` is `rotate-left`, `checkmark-1` is `checkmark`, and `cross-large` is `cross`.
- **Every line follows `strokeWidth`.** Bare waves, such as `wifi` and `rss-feed`, stay a little heavier than the rest, so they look the same weight.
- **634 Lucide names** work, up from 579. Some point to a better match, and `History` is no longer a plain clock.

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
