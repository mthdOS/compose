import { targetOf } from "./follow";
import { gliding } from "./place";

const root = document.documentElement;
/** How long to wait for a scroll to start. A link to the place on screen starts none. */
const PATIENCE = 500;
/** Without `scrollend`, which Safari has had since version 26.2, a scroll that is still for this long has arrived. */
const STILL = 120;
const reportsEnd = "onscrollend" in window;

let timer: number | undefined;
/** Where a halted trip left the page, until the next frame jumps there again. */
let place: number | undefined;

/** Ends the trip and says so with a `glideend` event. The page may have stopped short of the section. */
function arrive() {
  clearTimeout(timer);
  if (!gliding()) return;
  delete root.dataset.gliding;
  root.dispatchEvent(new Event("glideend"));
}

/** Moves the page at once. A browser ignores a jump to where the page already is, and carries on with a scroll. */
function jump(top: number) {
  scrollTo({ behavior: "instant", top: top > 0 ? top - 1 : 1 });
  scrollTo({ behavior: "instant", top });
}

/** Ends the trip where the page is now. */
function halt() {
  if (!gliding()) return;
  arrive();
  place = scrollY;
  jump(place);
  // Chromium scrolls on another thread, which adds its last step to the place after the jump.
  requestAnimationFrame(() => {
    if (place !== undefined) jump(place);
    place = undefined;
  });
}

/**
 * Makes a link to a section of this page scroll there. The router and the browser do the scrolling, and globals.css makes
 * it smooth while the page has `data-gliding`. Everything else, such as going back, still jumps.
 */
export function startGliding(): void {
  // Before the router hears the click, because it moves the page at once.
  addEventListener(
    "click",
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a");
      if (!link || !link.hash || !targetOf(link.href)) return;
      root.dataset.gliding = "";
      clearTimeout(timer);
      timer = window.setTimeout(arrive, PATIENCE);
    },
    { capture: true },
  );
  addEventListener(
    "scroll",
    () => {
      if (!gliding()) return;
      clearTimeout(timer);
      if (!reportsEnd) timer = window.setTimeout(arrive, STILL);
    },
    { passive: true },
  );
  addEventListener("scrollend", arrive);
  // Someone who scrolls has taken over.
  for (const type of ["wheel", "touchmove"]) addEventListener(type, arrive, { passive: true });
  // So has someone who opens another page or goes back. The router's own listener for `popstate` comes first, so by now
  // the page is where it was before. A link to a section sends a `popstate` too, without the router's state.
  document.addEventListener("astro:before-preparation", halt);
  // The next page can be here before the next frame. The router has already moved it to its own place.
  document.addEventListener("astro:after-swap", () => {
    if (place !== undefined) place = scrollY;
  });
  addEventListener("popstate", ({ state }) => state && halt());
}
