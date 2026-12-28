---
"@compose/ui": patch
---

Reduced motion and `data-motion="still"` now make every flavour instant. Before, `studio` kept its own durations, and so did any flavour set on an element inside the page.
