---
"@compose/ui": minor
---

Stop a textarea from growing without end.

- `Textarea` grows up to `--textarea-height-max`, 15rem or half the screen if that is less, and then its text scrolls. The resize handle stops there too.
- A height class such as `max-h-40` on `Textarea` now sets another limit. Before, the text ran past it.
- In a flex column with a limited height, a textarea shrinks to leave room for what is beside it.
- `InputGroup` with a textarea has the same limit, takes a height class the same way, and keeps its addons in view.
