# How Compose icons are drawn

One pen, a few keylines and a kit of shared parts draw every icon, so any two of them look related at any size. This
page has the rules, the reasons, and how each product applies them.

`bun run validate` enforces the rules marked **checked**. `bun run stageshow`, then `/symbols.html`, shows every icon
with the keylines over it.

## What earns a place

The set is a list of needs before it is a list of pictures. `icons-data/_needs.json` has 147 needs, such as "Close or
dismiss" or "Bugs and debugging", and names the products that have each one. Every line icon answers exactly one need
(**checked**). There is no icon for its own sake, and there are at most 840 files, line and filled together (**checked**).

An icon belongs when all of these hold:

1. **A screen needs it.** Name the control, state or object it stands for, in Pages, Compose UI and its docs, Sapling,
   Parade's docs, a software factory (agents, runs, builds, reviews, releases, fleets) or general software.
2. **Nothing here already says it.** One concept has one icon, as one concept has one word in the docs.
3. **It reads at 16px.** That is the size of most icons in Compose.
4. **It isn't a brand.** Logos of products and languages change on their owners' schedule and keep their own colours. Take
   them from [svgl.app](https://svgl.app).

Pictures of things that software rarely shows (animals, planets, zodiac signs, hairstyles) fail the first rule. Everyday
objects that people pick as a category, such as food, travel and health, are one need each under Categories.

## Where the icons are used

| Product          | Sizes                                         | Pen                   | How icons appear                                                                                                                                                  |
| ---------------- | --------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compose UI       | 16px, 18px for touch and toasts, 12px to 24px | 2.5 (`--icon-stroke`) | Beside a label in buttons, menus and fields, at 80% opacity. Filled for the status of a toast                                                                     |
| Compose docs     | 16px                                          | 1.75 on tiles         | Search, menu, copy, and the arrow on a link tile                                                                                                                  |
| Sapling          | 16px, 12px for the star count                 | 1.75 on tiles         | The same few as the docs, and a filled star                                                                                                                       |
| Parade's docs    | 14px and 16px                                 | Filled outlines       | Menu, close, copy, its success and failure, and an arrow. They come from another set today, and all of them are here                                              |
| Pages            | 16px and 18px                                 | 2                     | Bare icons with no box. Line for actions, filled for a state that lasts, such as a saved bookmark                                                                 |
| Software factory | 16px in rows, 24px in empty states            | 2 to 2.5              | Dense lists of runs, agents, builds and releases, where a column of icons is scanned by shape. This is why status shapes differ in outline and not only in colour |

Three things follow from this table:

- **The pen has to be live.** The same drawing is used at 1.75, 2 and 2.5, so an icon is a path with a stroke, not the
  outline of one.
- **The slot is square.** Every product gives an icon a square, so the widest icon is no wider than the largest circle.
- **The gaps have to survive 16px.** Two units on the grid are 1.33px there. Parts that are separate stay two units
  apart, and never less than about half a unit where a detail is dense.

## The pen

- 24 by 24 grid, one 2-unit stroke, round caps and round joins (**checked**). An icon never mixes two widths. No hairline, no tapered line.
- **Waves with nothing around them get a heavier pen,** because short lines in open space look lighter than the same line
  round a shape. `wifi`, `wifi-weak`, `wifi-no-signal` and `rss-feed` are drawn at 3, and `live`, `nfc` and
  `signal-tower`, which have more lines, at 2.5. Like SF Symbols' `wifi`, they gain less as the weight goes up, and at the
  heaviest weight every icon has the same pen. The waves of `volume-full` sit beside a shape and stay at 2.
- One colour, `currentColor` (**checked**). Every part has full strength, because a character can’t have a faint part.
- Lines are straight or 45° where the object allows, and curves are arcs of circles.
- A dot is a filled circle: radius 1.5 for punctuation (`circle-info`), 1 to 1.25 in groups (`calendar-days`), 2 or more
  when the dots are the icon (`dots-horizontal`) or the source of a wave (`live`). A dot is never a tiny ring, which would open at a thin stroke.

`createLucideIcon` puts `strokeWidth` on the root `<svg>`, a little more of it for the waves, and the build removes the
`stroke-width` of the children, so the prop and the `--icon-stroke` token reach every line. Filled icons have no stroke, so neither changes them.

## Keylines

Shapes that look the same size are not the same size: a square looks bigger than a circle of the same width. Each basic
shape has its own box, measured to the outside of the pen.

| Shape     | Compose | SF Symbols  | Examples                              |
| --------- | ------- | ----------- | ------------------------------------- |
| Circle    | 20      | 20          | `circle-check`, `clock`, `globe`      |
| Square    | 18      | 18          | `square-check`, `calendar`, `package` |
| Tall      | 16 × 20 | 16.4 × 21   | `file-text`, `bookmark`, `smartphone` |
| Wide      | 20 × 16 | 23 × 18     | `email`, `credit-card`, `folder`      |
| Bare mark | 16      | 15.6 – 16.8 | `checkmark`, `cross`, `plus`          |

Circle, square, tall and mark follow SF Symbols, so a Compose icon beside an Apple one looks the same size. **Wide
doesn't, on purpose.** SF Symbols sets its icons in lines of text, where a wide icon takes a wide space. Compose sets
them in square slots, and a 23-unit icon in a 24-unit slot would touch its neighbours and look larger than the rest of its column.

No icon is larger than 22 units, and all ink is at least 1 unit from the edge (**checked**).

## Shared parts

The same part is the same drawing everywhere it appears, so a tick in a circle and a tick on a calendar are one tick.

| Part                                 | Drawing                                                                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corner of a container                | Radius 3 at the centre of the line. Every card, window, page, package and folder                                                                   |
| Tick, cross, plus, minus             | `checkmark`, `cross`, `plus` and `minus`, at one of three sizes: alone (14 units between ends), inside a container (6 to 8), as a badge (4.5 to 6) |
| Arrowhead and chevron                | Two straight lines at 90° that meet in the pen's own round join. Never curved, never filled                                                        |
| Folded corner                        | `file-*` has one, because it is a file on disk. `page-*` has none, because it is a document in the app                                             |
| Person                               | A head of radius 3.5 above open shoulders                                                                                                          |
| Lock, shield, pencil, magnifier, ban | One drawing each as the icon, and one smaller drawing as the badge                                                                                 |
| Sparkle                              | Four points with drawn-in sides. It means "made or done by a model", and nothing else                                                              |
| Letters and figures                  | Drawn with the pen. No outlines from a font                                                                                                        |

## Badges

A badge says what happens to an object: `calendar-add`, `folder-shared`, `package-security`.

- It sits at the lower right, centred on 18, 18. The object opens there to make room and doesn't move, so a row of
  `folder`, `folder-add` and `folder-delete` holds still.
- It is the shared part at badge size. There are no badge-only symbols.
- A settings gear is the only solid badge, because its teeth close up as a line.

## Slashes

"Off" is a line from 3, 3 to 21, 21 over the icon: `bell-off`, `eye-slash`, `microphone-off`. Lines meet it on its lower
left and stop short on its upper right, so it stays clear without a halo.

## Filled icons

There are 138. Filled is for a state that lasts (saved, liked, selected), for severity (success, error, warning), for
playback, and for the current destination in a navigation bar. An action is always a line icon, so a filled icon always
says something is so, not that something can be done.

- **Same outline, same size.** The two swap in place without a jump (**checked**: within 1 unit).
- **A line inside the outline becomes a gap as wide as the pen.** If the line reaches the edge, the gap runs out through
  the edge: the shelf of `database` and the lid of `trash-can` cut the shape in two.
- **Parts that touch stay apart.** The clapper of a bell and its body keep a gap between them.
- **A line that only sticks out joins the body,** such as the rings of a calendar.
- **A hole is only for a hole.** The pupil of `eye-open` and the lens of `camera` are solid inside a ring-shaped gap, as an eye is.

If a filled drawing can't be told apart from its line icon, as with `history`, or loses what makes it recognisable, as
with `brain` or `rocket`, there is no filled icon. Use colour or a label for the state.

## One concept, one icon

`icons-data/_concepts.json` answers "which icon for X", and gives one icon for each concept. These are the choices that had more than one good answer:

| Concept  | Icon             | Why this one                                                                           |
| -------- | ---------------- | -------------------------------------------------------------------------------------- |
| Confirm  | `checkmark`      | A plain tick with a long arm, the closest to `checkmark` on iOS and macOS              |
| Close    | `cross`          | As large as the tick, because the two often swap                                       |
| Warning  | `triangle-alert` | The only triangle. An error is a circle with a cross, so the two differ without colour |
| Settings | `settings-gear`  | Its teeth stay open at 16px                                                            |
| Copy     | `copy`           | Two objects, not a clipboard. `clipboard` is paste                                     |
| Edit     | `pencil`         | `square-pencil` is for "compose something new"                                         |
| Delete   | `trash-can`      | `archive` is for what comes back, and `trash-permanently` for what doesn't             |
| Home     | `home`           | The door tells it from `shift`, which has the same outline                             |
| Agent    | `robot`          | `sparkle` marks what a model made. `agent` is an agent with others under it            |
| Person   | `people`         | `group` is two people, and `team` is three                                             |

## Names

A name says what the icon shows, in one or two words: `magnifying-glass`, `trash-can`, `calendar-add`.

- **No size, weight or version** (**checked**). `size` and `weight` are props, so there is a `cross` and no `cross-large`,
  and a `bell` and no `bell-2`. When a drawing came in several sizes, the one that reads best at 16px stayed.
- **A number only for what the icon shows:** `h1`, `columns-3`, `progress-25`, `rewind-15s`.
- **No two icons look the same** (**checked**), a line icon and its filled one included.
- **A name never means something else in Lucide.** `cross` closes things here, so Lucide's first-aid `Cross` isn't an alias.

Most names come from Blode Icons. `_successors.json` maps every Blode name that Compose doesn't carry to the icon that takes its place.

## With the typefaces

Compose Symbols, in [`@compose/fonts`](../fonts), has every icon as a character, generated from the same SVGs. It is
drawn to sit in a line of Compose Sans, Serif or Mono:

- **Weight.** At each weight, the pen is as wide as the stem of a Compose Sans capital: 43, 84 and 191 thousandths of
  an em at 100, 400 and 950. Bold text gets bold icons. Filled icons keep one shape.
- **Size.** The 20-unit circle is 1.41 times as tall as a capital, and SF Symbols uses 1.42.
- **Height.** The middle of the grid is the middle of the capitals, which is also the middle of the line.
- **Width.** 1.2em, exactly two characters of Compose Mono, so icons keep columns in code and terminals aligned.

`icons-data/_codepoints.json` holds the characters, from U+F5000 for lines and 0x1000 higher for the filled form. They
are in a private area that SF Symbols, Nerd Fonts and Compose Sans don't use. A character never changes its icon, and the character of a
removed icon is not used again.

The same measure picks the pen for a component. Beside 14px text, a 16px icon matches the stems at 1.76 for Regular, 2.17
for Medium and 2.58 for SemiBold. So the tiles of the docs, with Regular text, use 1.75. Compose UI has Medium labels and
draws icons at 80% opacity, and 2.5 makes up for the lost contrast.

## Add or change an icon

1. Write the need in `_needs.json`, or find the one it joins. If no product has it, stop here.
2. Draw centre lines on the 24 grid with a 2-unit round pen. Start from the keyline, and copy the parts from icons that have them.
3. Save `icons-svg/<name>.svg`, and `<name>-filled.svg` only if it has a lasting state.
4. Write `icons-data/<name>.json` with its category and search words.
5. Run `bun run codepoints`, then `bun run validate`. From the root, run `bun run build:symbols-font` (needs `uv`), and commit
   the font with the icon.
6. Look at it in `bun run stageshow` at 16px, in light and dark, next to the icons it will sit beside.
