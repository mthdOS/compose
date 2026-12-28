import { swapFunctions } from "astro:transitions/client";
import { type View, pageOf, viewOf } from "./address";
import { startGliding } from "./glide";
import { point, prepareLabels, track, untrack } from "./navigation";
import { carry, measure } from "./place";

/** What differs between pages: the reading column and the margin beside it. Everything else stays as it is. */
const REGIONS = ["main", "[data-margin]"];
const root = document.documentElement;

/** Where to scroll once a page and its Markdown have swapped. Unset, the router decides. */
let place: number | undefined;
/** Where the last change of view left the page and its Markdown. Changing back without scrolling returns there exactly. */
let tops: Partial<Record<View, number>> = {};

/** The newest click, and the one whose page is going in. They differ when a second click comes midway. */
let newest: AbortSignal | undefined;
let swapping: AbortSignal | undefined;

const samePage = (from: URL, to: URL) => pageOf(from.pathname) === pageOf(to.pathname);
const sameView = (from: URL, to: URL) =>
  samePage(from, to) && viewOf(from.pathname) === viewOf(to.pathname);

/** Longer than any fade. Firefox sometimes never reports the end of a fade that turned around midway. */
const PATIENCE = 250;

/** Fades the content out and waits for it. globals.css has the timing. */
async function leave() {
  root.dataset.switching = "";
  const parts = [...document.querySelectorAll("[data-view]")];
  await Promise.race([
    Promise.allSettled(
      parts.flatMap((part) => part.getAnimations()).map(({ finished }) => finished),
    ),
    new Promise((resolve) => setTimeout(resolve, PATIENCE)),
  ]);
}

function enter() {
  // Reading a style makes the browser take the hidden state as the start of the fade.
  for (const part of document.querySelectorAll("[data-view]")) void getComputedStyle(part).opacity;
  delete root.dataset.switching;
}

/** The view on screen. */
const shown = () =>
  document.querySelector("main [data-view=markdown]:not([hidden])") ? "markdown" : "page";

/** Shows a page or its Markdown. Both are already in the document. */
function show(view: View) {
  for (const part of document.querySelectorAll<HTMLElement>("[data-view]")) {
    part.hidden = part.dataset.view !== view;
    if (!part.hidden && part.dataset.title) document.title = part.dataset.title;
  }
}

/** Astro links a page's large stylesheets and writes the small ones into its head. */
const STYLES = "link[rel=stylesheet], style";
const nameOf = (sheet: Element) => sheet.getAttribute("href") ?? sheet.textContent;

/** Puts the content of the next page in this document. */
function replace(next: Document) {
  swapFunctions.deselectScripts(next);
  document.title = next.title;
  for (const selector of ["meta[name=description]", "link[rel=canonical]"]) {
    const [old, fresh] = [document, next].map((page) => page.head.querySelector(selector));
    if (old && fresh) old.replaceWith(fresh);
  }
  // Styles only add up. The ones on this page may belong to the parts that stay.
  const known = new Set([...document.head.querySelectorAll(STYLES)].map(nameOf));
  for (const sheet of next.head.querySelectorAll(STYLES)) {
    if (!known.has(nameOf(sheet))) document.head.append(sheet);
  }
  for (const selector of REGIONS) {
    const [old, fresh] = [document, next].map((page) => page.querySelector(selector));
    if (old && fresh) old.replaceChildren(...fresh.childNodes);
  }
}

/**
 * Makes Astro's router change the page without a view transition. The content has its own fade, and while a view
 * transition starts and ends, a click on a link can land on `<html>` and be lost.
 */
function skipViewTransitions() {
  document.startViewTransition = (options) => {
    const update = typeof options === "function" ? options : options?.update;
    const done = Promise.resolve().then(async () => {
      await update?.();
    });
    return {
      finished: done,
      ready: done,
      skipTransition: () => {},
      types: new Set(),
      updateCallbackDone: done,
    };
  };
}

/** Makes a link change only the content of the page. Astro's router loads the page and keeps the history. */
export function start(): void {
  if ("startViewTransition" in document) skipViewTransitions();

  /** Set while the browser shows its own animation for a swipe back, which a second one would repeat. */
  let swiped = false;
  addEventListener("popstate", (event) => (swiped = event.hasUAVisualTransition), {
    capture: true,
  });

  document.addEventListener("astro:before-preparation", (event) => {
    const { from, loader, navigationType, signal, to } = event;
    const still = sameView(from, to) || (swiped && navigationType === "traverse");
    swiped = false;
    newest = signal;
    untrack();
    point(to);
    event.loader = async () => {
      if (!samePage(from, to)) await loader();
      if (!still && !signal.aborted && !event.defaultPrevented) await leave();
    };
    // Another click takes over: the content comes back unless that one fades it too.
    signal.addEventListener("abort", () => {
      delete root.dataset.switching;
      point(location);
      track();
    });
  });

  document.addEventListener("astro:before-swap", (event) => {
    const { from, navigationType, newDocument, sourceElement, to } = event;
    swapping = event.signal;
    event.swap = () => {
      const focused = document.activeElement;
      if (samePage(from, to)) {
        // After fast clicks, the address this change started from may not be what is on screen.
        const here = shown();
        const there = viewOf(to.pathname);
        const top = scrollY;
        const stops = measure(here);
        show(there);
        if (sourceElement?.matches("[data-view-link]") && navigationType !== "traverse") {
          // Firefox scrolls to parts of a pixel at the end of a page.
          const still = Math.abs((tops[here] ?? -1) - top) < 1;
          place = (still && tops[there]) || carry(top, stops, measure(there));
          tops = { [here]: top, [there]: place };
        }
      } else {
        tops = {};
        replace(newDocument);
      }
      // Focus on something that has gone moves to the new content.
      if (focused !== document.activeElement || focused?.closest("[hidden]")) {
        document.querySelector("main")?.focus({ preventScroll: true });
      }
    };
  });

  document.addEventListener("astro:after-swap", () => {
    // The router adds one announcement for each page and expects the body to be replaced.
    for (const old of document.querySelectorAll(".astro-route-announcer")) old.remove();
    if (place !== undefined) scrollTo({ top: place, behavior: "instant" });
    place = undefined;
    if (swapping !== newest) return;
    point(location);
    track();
    enter();
  });

  // A page kept in memory by the browser comes back as it was left, which may be halfway through a fade.
  addEventListener("pageshow", ({ persisted }) => {
    if (persisted) enter();
  });

  // Text wraps again at another width, so the same position shows something else.
  addEventListener("resize", () => (tops = {}));

  prepareLabels();
  startGliding();
  track();
}
