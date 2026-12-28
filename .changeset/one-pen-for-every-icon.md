---
"@compose/symbols": major
"@compose/ui": patch
---

The icon set is now 694 line icons and 140 filled ones, one for each need, all drawn with the same pen on the same grid.

- **Fewer icons.** Duplicates, brand logos and pictures that no product uses are gone. Take logos from [svgl.app](https://svgl.app).
- **Every line follows `strokeWidth`.** No icon keeps a width of its own.
- **Icons have characters.** The new Compose Symbols font has every icon, and `@compose/symbols/codepoints` gives the number of each. They work in any text set in Compose Sans, Serif or Mono, and follow its weight.
- **623 Lucide names** work, up from 579. Some point to a better match, and `History` is no longer a plain clock.
- A Toast with the type `warning` shows a triangle, so it no longer looks like an error in another colour. A loading Toast spins the same ring as Spinner.

If you import an icon that is gone, the build fails. `packages/symbols/icons-data/_successors.json` has the replacement for each of the old names. The common ones:

| Before                                      | After                                   |
| ------------------------------------------- | --------------------------------------- |
| `CopySimpleIcon`                            | `SquareBehindSquare1Icon` or `CopyIcon` |
| `SettingsGear1Icon`, `SettingsGear3Icon`    | `SettingsGear2Icon` or `SettingsIcon`   |
| `ExclamationCircleFilledIcon` for a warning | `ExclamationTriangleFilledIcon`         |
| `LoadingCircleFilledIcon`                   | `LoadingCircleIcon`                     |
| `Checkmark2Icon`                            | `Checkmark1Icon` or `CheckIcon`         |
| `CrossMediumIcon`, `CrossSmallIcon`         | `CrossLargeIcon` or `XIcon`             |
| `PlusLargeIcon`, `PlusSmallIcon`            | `PlusMediumIcon` or `PlusIcon`          |
| `Newspaper1Icon`, which drew a book         | `BookOpenIcon`                          |
| `HistoryFilledIcon`                         | `HistoryIcon`                           |
