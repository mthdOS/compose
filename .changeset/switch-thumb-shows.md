---
"@compose/ui": minor
---

A switch's thumb now shows on its track in every theme and flavour. It is grey while the switch is off and `--primary-foreground` while it is on. The `--thumb` token is gone: set `--muted-foreground` or `--primary-foreground` instead, or style `[data-slot="switch-thumb"]`. In high contrast mode, the switch in a menu item now shows its state too.
