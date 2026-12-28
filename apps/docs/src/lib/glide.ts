import { targetOf } from "./follow";
import { gliding } from "./place";

const root = document.documentElement;
/** How long to wait for a scroll to start. A link to the place on screen starts none. */
const PATIENCE = 500;
/** Without `scrollend`, which Safari has had since version 26.2, a scroll that is still for this long has arrived. */
const STILL = 120;
const reportsEnd = "onscrollend" in window;

let timer: number | undefined;

function arrive() {
  clearTimeout(timer);
  delete root.dataset.gliding;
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
}
