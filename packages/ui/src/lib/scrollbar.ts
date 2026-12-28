const FADING = '[data-scrollbar="fade"]';
const SCROLLING = "data-scrolling";
/** How long the scrollbar stays after the last movement, before `styles/scrollbar.css` fades it. */
const HOLD = 500;
/** A scroll this soon after a wheel, touch or key is the person's. Any other was started by a script. */
const RECENT = 200;

/** The element whose own scrollbar the pointer is on. An overlay scrollbar takes no room, so it never counts. */
function scrollbarUnder({ offsetX, target }: PointerEvent): HTMLElement | undefined {
  if (!(target instanceof HTMLElement) || !target.matches(FADING)) return undefined;
  return offsetX < 0 || offsetX >= target.clientWidth ? target : undefined;
}

/**
 * Shows the scrollbar of an element with `data-scrollbar="fade"` only while it is in use: during a scroll, and while a
 * pointer rests on the scrollbar or holds it. Safari doesn't report a pointer resting there, so in Safari only holding
 * counts. A scroll that a script starts, such as bringing the current link into view, doesn't show it.
 *
 * Call it once per app and call the returned function to stop. It covers elements added later. In an app that never
 * calls it, those elements scroll without a scrollbar.
 */
export function trackScrolling(root: HTMLElement = document.documentElement): () => void {
  const timers = new Map<Element, ReturnType<typeof setTimeout>>();
  let input = Number.NEGATIVE_INFINITY;
  let hovered: HTMLElement | undefined;
  let pressed: HTMLElement | undefined;

  const hide = (element: Element) => {
    clearTimeout(timers.get(element));
    timers.delete(element);
    element.removeAttribute(SCROLLING);
  };
  const show = (element: Element) => {
    clearTimeout(timers.get(element));
    element.setAttribute(SCROLLING, "");
    timers.set(
      element,
      setTimeout(
        () => (element === hovered || element === pressed ? show(element) : hide(element)),
        HOLD,
      ),
    );
  };

  const onInput = (event: Event) => {
    // Enter follows a link, and the page it opens may scroll the list by script.
    if (!(event instanceof KeyboardEvent && event.key === "Enter")) input = performance.now();
  };
  const onScroll = ({ target }: Event) => {
    if (!(target instanceof Element) || !target.matches(FADING)) return;
    const byPerson = target === pressed || performance.now() - input < RECENT;
    // Momentum goes on after the last touch, so a scroll that is already showing keeps showing.
    if (byPerson || timers.has(target)) show(target);
  };
  const onPointerMove = (event: PointerEvent) => {
    // A browser may not report the release of its own scrollbar.
    if (event.buttons === 0) pressed = undefined;
    hovered = event.pointerType === "touch" ? undefined : scrollbarUnder(event);
    if (hovered) show(hovered);
  };
  const onPointerDown = (event: PointerEvent) => {
    pressed = scrollbarUnder(event);
    if (pressed) show(pressed);
  };
  const onPointerUp = () => (pressed = undefined);
  const onPointerLeave = () => (hovered = undefined);

  const listening = new AbortController();
  // Capture, because scroll events don't bubble and a handler that stops propagation could hide the others.
  const options = { capture: true, passive: true, signal: listening.signal };
  root.addEventListener("wheel", onInput, options);
  root.addEventListener("touchmove", onInput, options);
  root.addEventListener("keydown", onInput, options);
  root.addEventListener("scroll", onScroll, options);
  root.addEventListener("pointermove", onPointerMove, options);
  root.addEventListener("pointerdown", onPointerDown, options);
  root.addEventListener("pointerup", onPointerUp, options);
  root.addEventListener("pointercancel", onPointerUp, options);
  root.addEventListener("pointerleave", onPointerLeave, { signal: listening.signal });

  return () => {
    listening.abort();
    for (const element of timers.keys()) hide(element);
  };
}
