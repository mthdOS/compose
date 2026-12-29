# How Compose icons are drawn

One pen, a few keylines and a kit of shared parts draw every icon, so any two of them look related at any size. This
page has the rules, the reasons, and how each product applies them.

`bun run validate` enforces the rules marked **checked**. `bun run stageshow`, then `/symbols.html`, shows every icon
with the keylines over it.

## What earns a place

The set is a list of needs before it is a list of pictures. `icons-data/_needs.json` has 148 needs, such as "Close or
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
| Parade's docs    | 14px and 16px                                 | 1.75 on tiles         | Menu, close, copy, its success and failure, and an arrow, through Sapling                                                                                         |
| Pages            | 16px and 18px                                 | 2                     | Bare icons with no box. The next section goes through them                                                                                                        |
| Software factory | 16px in rows, 24px in empty states            | 2 to 2.5              | Dense lists of runs, agents, builds and releases, where a column of icons is scanned by shape. This is why status shapes differ in outline and not only in colour |

Three things follow from this table:

- **The pen has to be live.** The same drawing is used at 1.75, 2 and 2.5, so an icon is a path with a stroke, not the
  outline of one.
- **The slot is square.** Every product gives an icon a square, so the widest icon is no wider than the largest circle.
- **The gaps have to survive 16px.** Two units on the grid are 1.33px there. Parts that are separate stay two units
  apart, and never less than about half a unit where a detail is dense.

## What Pages shows

Pages has more icons on screen than any other product, so its screens decide the drawing. An icon that Pages shows keeps
the drawing it has there, and the rest of its family follows.

| Place in Pages                    | Icons                                                                                                           | What the place asks of the drawing                                                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab bar on the phone              | `layout-align-bottom` for Feeds, `compass-pointer` for Explore, `magnifying-glass`                              | Line, and filled when selected. Both forms have the same outline, so a tab doesn't move when you choose it. The pointer leans 45° like a needle, because upright it reads as "you are here" |
| Source menu and folders           | `chevrons-up-down`, `checklist`, `bars-three`, `reorder`, `square-pencil`, `trash-can`                          | Read as a column at 16px, so each has an outline of its own                                                                                                                                 |
| Menu over a list                  | `sort-descending` for Latest, `sort-ascending` for Oldest                                                       | One lies above the other, so only the direction differs. Sorting folders is `reorder`, a different drawing for a different menu                                                             |
| Settings                          | `clock`, `file-import`, `receipt-bill`, `robot-head`, `blank-page`, `toggle`, `chat-bubble`                     | One kind of thing in each row and no selected state, so all are lines. `robot-head` is Personalization: a face that looks at you. `brain` stays for a model that thinks                     |
| Command palette                   | `bookmark`, `clock`, `folder`, `plus` in a circle, `file-import`, `file-export`, `square-pencil`, `star`, `pin` | All filled. Small solids are quicker to scan in a list that changes with every key. This is why the two file icons and the pencil have a filled form                                        |
| Toolbar over an article           | `arrow-share-right`, `copy` and `checkmark`, `bookmark`, `dots-horizontal`                                      | `copy` turns into `checkmark` in place, and `bookmark` fills when saved, so each pair has the same middle                                                                                   |
| Reader controls                   | `text`, `translate`, `rectangle`, `plus` and `minus`, `chevron-left`                                            | `plus` and `minus` sit on either side of a number, so they have one length. `cross` is the same plus turned by 45°                                                                          |
| Sidebar on the web                | `plus`, `settings-gear` filled, `drag-handle`                                                                   | `settings-gear` is a nut with six straight sides. It stays open at 16px, where the teeth of a cog close up                                                                                  |
| Account, and things that go wrong | `lock`, `shield-crossed`, `triangle-alert`, `cloud-off`, `bell-off`, `eye-slash`                                | The shape says how serious it is before the colour does                                                                                                                                     |

Three icons differ from Pages on purpose. `rss-feed` is heavier, like all waves with nothing around them. `chat-bubble`
is a true circle, so it lines up with the other round icons. The letters of `title-case` are drawn with the pen, not
taken from a font.

## The pen

- 24 by 24 grid, one 2-unit stroke, round caps and round joins (**checked**). An icon never mixes two widths. No hairline, no tapered line.
- **Waves with nothing around them get a heavier pen,** because short lines in open space look lighter than the same line
  round a shape. `wifi`, `wifi-weak`, `wifi-no-signal` and `rss-feed` are drawn at 3, and `live`, `nfc` and
  `signal-tower`, which have more lines, at 2.5. They gain less as the weight goes up, and at the heaviest weight every
  icon has the same pen. The waves of `volume-full` sit beside a shape and stay at 2.
- One colour, `currentColor` (**checked**). Every part has full strength, because a character can’t have a faint part.
- A dot is a filled circle: radius 1.5 for punctuation (`circle-info`), 1 to 1.25 in groups (`calendar-days`), 2 or more
  when the dots are the icon (`dots-horizontal`) or the source of a wave (`live`). A dot is never a tiny ring, which would open at a thin stroke.

`createLucideIcon` puts `strokeWidth` on the root `<svg>`, a little more of it for the waves, and the build removes the
`stroke-width` of the children, so the prop and the `--icon-stroke` token reach every line. Filled icons have no stroke, so neither changes them.

## Points

A set looks like the work of one hand when its lines turn, end and meet in one way. `validate.mts` reads the points of
every icon for these rules (**checked**, except where noted).

- **Straight lines and arcs of circles, and nothing else.** No curve drawn by eye. Four things have a curve of their own
  because they aren't circles: a circle seen at an angle (`globe`, `atom`, `database`), a plotted function
  (`animation-ease`, `sankey-chart`), handwriting (`signature`, `draw`) and the sparkle.
- **An open line turns on the pen, and a closed shape turns on a radius.** The arm of an arrow, a tick or a chevron has a
  bare point that the round join softens. A shape with an inside has a radius that depends on its size: 3 for a
  container, 2 for a part 6 to 10 units wide, 1.5 for 4 to 5, and 1 for anything smaller. (Not checked.)
- **Whole and half units.** A line is level, upright or at 45° where the object allows it. No line is a few tenths of a
  degree off, except in the four icons that lean as a whole or have the arms of a star.
- **A line that meets another ends on it.** Its last point is on the middle of the other line, not near it.
- **No leftovers.** No segment under 0.2 units, no straight line in two pieces, no straight line written as a curve, no
  outline that stops short of its start, no kink where a line should run on.
- **A part too small to have an inside is solid,** such as the small sparkle of `sparkles`.

## Keylines

Shapes that look the same size are not the same size: a square looks bigger than a circle of the same width. Each basic
shape has its own box, measured to the outside of the pen.

| Shape     | Size    | Examples                                       |
| --------- | ------- | ---------------------------------------------- |
| Circle    | 20      | `circle-check`, `clock`, `globe`, `robot-head` |
| Square    | 18      | `square-check`, `package`, `layout-grid`       |
| Tall      | 16 × 20 | `file-text`, `bookmark`, `page-text`           |
| Wide      | 20 × 16 | `email`, `credit-card`, `sidebar-left`         |
| Bare mark | 16      | `checkmark`, `arrow-right`                     |
| Plus      | 18      | `plus`, `minus`, and `cross`, the same at 45°  |

**Wide is no wider than the circle, on purpose.** Every product sets its icons in square slots, and a 23-unit icon in a
24-unit slot would touch its neighbours and look larger than the rest of its column.

No icon is larger than 22 units, and all ink is at least 1 unit from the edge (**checked**).

## Shared parts

The same part is the same drawing everywhere it appears, so a tick in a circle and a tick on a calendar are one tick.

| Part                                 | Drawing                                                                                                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corner of a container                | Radius 3 at the centre of the line. Every card, window, page, package and folder                                                                         |
| Tick, cross, plus, minus             | `checkmark`, `cross`, `plus` and `minus`, at one of three sizes: alone (14 to 16 units between ends), inside a container (6 to 8), as a badge (4.5 to 6) |
| Arrowhead and chevron                | Two straight lines at 90° that meet in the pen's own round join. Never curved, never filled                                                              |
| Folded corner                        | `file-*` has one, because it is a file on disk. `page-*` has none, because it is a document in the app                                                   |
| Person                               | A round head above shoulders that don't touch it, the same in all 13 icons with a person                                                                 |
| Settings nut                         | Six straight sides round a hole. `settings-gear`, and the badge of `people-gear`                                                                         |
| Curl and small ring                  | A page curls at one corner only. An arrow that goes round has the head of `refresh`                                                                      |
| Lock, shield, pencil, magnifier, ban | One drawing each as the icon, and one smaller drawing as the badge                                                                                       |
| Sparkle                              | Four points with drawn-in sides. It means "made or done by a model", and nothing else                                                                    |
| Letters and figures                  | Drawn with the pen. No outlines from a font                                                                                                              |

## Badges

A badge says what happens to an object: `calendar-add`, `folder-shared`, `package-security`.

- It sits at the lower right, centred on 18, 18. The object opens there to make room and doesn't move, so a row of
  `folder`, `folder-add` and `folder-delete` holds still.
- It is the shared part at badge size. There are no badge-only symbols.
- "Unread" is a solid dot at the upper right, where a count would be.

## Slashes

"Off" is a line from 3, 3 to 21, 21 over the icon: `bell-off`, `eye-slash`, `microphone-off`. Lines meet it on its lower
left and stop short on its upper right, so it stays clear without a halo.

## Filled icons

There are 142. Filled is for a state that lasts (saved, liked, selected), for severity (success, error, warning), for
playback, and for the current destination in a navigation bar. An action is a line icon, so a filled icon
says something is so, not that something can be done. A command palette is the exception: there every icon is filled.

- **Same outline, same size.** The two swap in place without a jump (**checked**: within 1 unit).
- **A line inside the outline becomes a gap as wide as the pen.** If the line reaches the edge, the gap runs out through
  the edge: the shelf of `database` and the lid of `trash-can` cut the shape in two.
- **A part in front has a gap round it,** three quarters of the pen wide: the arrow of `file-import`, the front bubble of
  `chat-bubbles`, the clip of `clipboard`.
- **A cut leaves no sharp splinter.** A point under 76° gets a radius of 0.5.
- **Parts that touch stay apart.** The clapper of a bell and its body keep a gap between them.
- **A line that only sticks out joins the body,** such as the rings of a calendar.
- **A hole is only for a hole.** The pupil of `eye-open` and the lens of `camera` are solid inside a ring-shaped gap, as an eye is.

If a filled drawing can't be told apart from its line icon, as with `history`, or loses what makes it recognisable, as
with `brain` or `rocket`, there is no filled icon. Use colour or a label for the state.

## One concept, one icon

`icons-data/_concepts.json` answers "which icon for X", and gives one icon for each concept. These are the choices that had more than one good answer:

| Concept  | Icon              | Why this one                                                                           |
| -------- | ----------------- | -------------------------------------------------------------------------------------- |
| Confirm  | `checkmark`       | A plain tick with a long arm, the closest to `checkmark` on iOS and macOS              |
| Close    | `cross`           | As large as the tick, because the two often swap                                       |
| Warning  | `triangle-alert`  | The only triangle. An error is a circle with a cross, so the two differ without colour |
| Settings | `settings-gear`   | The nut that Pages shows. It has no teeth to close up at 16px                          |
| Explore  | `compass-pointer` | The needle on its own, as in the tab bar of Pages. `compass` is the instrument         |
| You      | `robot-head`      | What a model has learned about you: Personalization in Pages                           |
| Copy     | `copy`            | Two objects, not a clipboard. `clipboard` is paste                                     |
| Edit     | `pencil`          | `square-pencil` is for "compose something new"                                         |
| Delete   | `trash-can`       | `archive` is for what comes back, and `trash-permanently` for what doesn't             |
| Home     | `home`            | The door tells it from `shift`, which has the same outline                             |
| Agent    | `robot`           | `sparkle` marks what a model made. `agent` is an agent with others under it            |
| Person   | `people`          | `group` is two people, and `team` is three                                             |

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
- **Size.** The 20-unit circle is 1.41 times as tall as a capital, so it reaches a little above and below the line of text.
- **Height.** The middle of the grid is the middle of the capitals, which is also the middle of the line.
- **Width.** 1.2em, exactly two characters of Compose Mono, so icons keep columns in code and terminals aligned.

`icons-data/_codepoints.json` holds the characters, from U+F5000 for lines and 0x1000 higher for the filled form. They
are in a private area that Compose Sans, Serif and Mono don't use. A character never changes its icon, and the character of a
removed icon is not used again.

The same measure picks the pen for a component. Beside 14px text, a 16px icon matches the stems at 1.76 for Regular, 2.17
for Medium and 2.58 for SemiBold. So the tiles of the docs, with Regular text, use 1.75. Compose UI has Medium labels and
draws icons at 80% opacity, and 2.5 makes up for the lost contrast.

## Add or change an icon

1. Write the need in `_needs.json`, or find the one it joins. If no product has it, stop here.
2. If Pages shows it, start from the drawing that Pages has. Draw centre lines on the 24 grid with a 2-unit round pen,
   from the keyline, and copy the parts from icons that have them.
3. Save `icons-svg/<name>.svg`, and `<name>-filled.svg` only if it has a lasting state.
4. Write `icons-data/<name>.json` with its category and search words.
5. Run `bun run codepoints`, then `bun run validate`. From the root, run `bun run build:symbols-font` (needs `uv`), and commit
   the font with the icon.
6. Look at it in `bun run stageshow` at 16px, in light and dark, next to the icons it will sit beside.
