const ATTRIBUTE = "data-pointer-focus";

/**
 * Tells pointer focus from keyboard focus. Browsers match `:focus-visible` on a text field however it was
 * focused, so without this a clicked field draws the full keyboard ring. While the last input was a
 * pointer, `<html>` carries `data-pointer-focus` and fields draw the fainter `--focus-wash`. Tab, an arrow
 * key or Escape brings the ring back; other typing does not.
 *
 * Call it once per app and call the returned function to stop. An app that never calls it gets the full
 * ring on every focused field.
 */
export function trackPointerFocus(root: HTMLElement = document.documentElement): () => void {
  const onPointerDown = () => root.setAttribute(ATTRIBUTE, "");
  const onKeyDown = ({ key }: KeyboardEvent) => {
    if (key === "Tab" || key === "Escape" || key.startsWith("Arrow")) {
      root.removeAttribute(ATTRIBUTE);
    }
  };
  // Capture, so a handler that stops propagation cannot hide the event.
  root.addEventListener("pointerdown", onPointerDown, true);
  root.addEventListener("keydown", onKeyDown, true);
  return () => {
    root.removeEventListener("pointerdown", onPointerDown, true);
    root.removeEventListener("keydown", onKeyDown, true);
    root.removeAttribute(ATTRIBUTE);
  };
}
