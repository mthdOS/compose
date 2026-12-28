import { server } from "vitest/browser";

/** On a Mac, Safari's Tab skips buttons and links unless the person turned that on; Option+Tab always reaches them. */
export const TAB =
  server.browser === "webkit" && server.platform === "darwin" ? "{Alt>}{Tab}{/Alt}" : "{Tab}";
