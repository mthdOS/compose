/** A smaller difference is a browser toolbar on its way in or out. */
const SMALLEST_KEYBOARD = 60;

const PROPERTIES = ["--keyboard-top", "--keyboard-inset"] as const;

let tracking = 0;

/**
 * Keeps what an on-screen keyboard covers in two lengths on `<html>`, because a phone lays fixed boxes out as if
 * the keyboard were not there. `--keyboard-inset` is the height it takes from the bottom, and `--keyboard-top` how
 * far the browser has moved the page up to show the focused field. A box that is fixed between the two stays in
 * view. Both are unset while no keyboard is open, so give them a fallback of `0px`.
 *
 * Call the returned function to stop. The lengths go with the last caller.
 */
export function trackKeyboard(root: HTMLElement = document.documentElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};

  const clear = () => {
    for (const property of PROPERTIES) root.style.removeProperty(property);
  };
  /** Returns whether a keyboard is open. */
  const measure = () => {
    const covered = window.innerHeight - viewport.height;
    // Zooming in with two fingers also shrinks the visible part.
    if (viewport.scale !== 1 || covered < SMALLEST_KEYBOARD) {
      clear();
      return false;
    }
    const top = Math.max(0, viewport.offsetTop);
    root.style.setProperty("--keyboard-top", `${top}px`);
    root.style.setProperty("--keyboard-inset", `${Math.max(0, covered - top)}px`);
    return true;
  };
  /** The box is shorter once the keyboard is up, so the field may have left the part that shows. */
  const reveal = () => {
    if (measure()) document.activeElement?.scrollIntoView({ block: "nearest" });
  };

  tracking += 1;
  measure();
  viewport.addEventListener("resize", reveal);
  viewport.addEventListener("scroll", measure);
  return () => {
    viewport.removeEventListener("resize", reveal);
    viewport.removeEventListener("scroll", measure);
    tracking -= 1;
    if (tracking === 0) clear();
  };
}
