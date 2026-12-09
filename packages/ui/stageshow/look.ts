import type { LookTokens } from "./kit";

/**
 * Compose as a Stageshow look. The stage's frames (window chrome, phone, cursor) read `--ss-*` tokens;
 * pointing them at Compose's role tokens makes the frames follow the active flavour and theme, so a
 * scene reads as the product it contains. Compose components inside the stage need no mapping: they
 * already read their own tokens from the page.
 */
export const composeLook: LookTokens = {
  "--ss-canvas": "var(--background)",
  "--ss-surface": "var(--card)",
  "--ss-chrome": "var(--card)",
  "--ss-well": "var(--muted-solid)",
  "--ss-raised": "var(--surface-raised)",
  "--ss-line": "var(--border)",
  "--ss-line-faint": "var(--border)",
  "--ss-text-strong": "var(--foreground)",
  "--ss-text": "var(--foreground)",
  "--ss-text-faint": "var(--muted-foreground)",
  "--ss-accent": "var(--primary)",
  "--ss-font": "var(--font-sans)",
  "--ss-mono": "var(--font-mono)",
  "--ss-radius-sm": "var(--corner-md)",
  "--ss-radius-md": "var(--corner-lg)",
  "--ss-radius-lg": "var(--corner-xl)",
  "--ss-radius-window": "var(--corner-2xl)",
};

export interface SceneProps {
  /** Follows the page's dark class so the stage's own chrome matches the components inside it. */
  dark: boolean;
}
