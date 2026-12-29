---
"@compose/ui": minor
---

Drawers, and dialogs that sit at the bottom of a phone screen, now reach the top and bottom edges in Safari on iPhone, behind the clock and the toolbar. A drawer's backdrop covers the whole page there, however far it is scrolled.

Dialogs, drawers and the command palette stay above the on-screen keyboard. They fit the room it leaves, and the focused field stays in view. `trackKeyboard` in `lib/keyboard` gives your own fixed boxes the same lengths, `--keyboard-inset` and `--keyboard-top`.

A bottom drawer with a footer no longer leaves room for the home indicator twice.
