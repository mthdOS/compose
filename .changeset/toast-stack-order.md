---
"@compose/ui": minor
---

A toast that gets a new message comes to the front of the stack, so its text and action are no longer hidden behind newer toasts.

Toasts now close by type: success after 2 seconds, other messages after 4, and any message with an action after 5. Set `timeout` on a toast or on `ToastProvider` to choose your own.

The stack sits tighter, and toasts leave past the screen edge they came from. `toastManager.promise` can leave out `success` or `error` to close the toast on that result.
