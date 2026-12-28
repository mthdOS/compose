---
"@compose/ui": patch
---

Stop exporting helpers that only their own file used: `CursorGrowIcon`, `selectTriggerIconClassName`, `skeletonShimmerClassName`, `TRANSITION_EASE_OUT`, `SCRUBBER_MIN_PITCH`, `bottomOf` and `useBridged`. Components look and behave as before.
