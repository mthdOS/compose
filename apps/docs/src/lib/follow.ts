import { pageOf, viewOf } from "./address";
import { gliding, isAt, sectionsOf } from "./place";

/** The part of this page that a link leads to: the element its hash names, or `main` without a hash. A link to another page has none. In the Markdown, it is the same section there. */
export function targetOf(href: string): Element | null {
  const { hash, pathname } = new URL(href, location.href);
  if (pageOf(pathname) !== pageOf(location.pathname)) return null;
  if (hash === "") return document.querySelector("main");
  const target = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!target || viewOf(location.pathname) === "page") return target;
  return sectionsOf("markdown")[sectionsOf("page").indexOf(target)] ?? target;
}

/** The last visible target above the reading line. The line is a third of the way down the screen, and drops to the bottom over the last screenful, so that short parts at the end of the page each get their turn. */
export function currentOf(targets: Element[]): Element | undefined {
  const { clientHeight, scrollHeight, scrollTop } = document.documentElement;
  const left = scrollHeight - clientHeight - scrollTop;
  // At the top, the first part is current even where the whole page nearly fits on the screen.
  const end = scrollTop > 0 ? clientHeight - left : 0;
  // A target jumped to lands under the sticky bar, so on a very short screen the line stays below that.
  const line = Math.max(clientHeight / 3, 96, end);
  return targets.findLast(
    (target) => target.getClientRects().length > 0 && target.getBoundingClientRect().top < line,
  );
}

/**
 * Calls `change` with the link whose part of the page is on screen, now and each time that changes. Links go in
 * page order. With fewer than two parts to tell apart it never calls. Returns a function that stops it.
 */
export function follow(
  links: Iterable<HTMLAnchorElement>,
  change: (link: HTMLAnchorElement | undefined) => void,
): () => void {
  const parts = new Map<Element, HTMLAnchorElement>();
  for (const link of links) {
    const target = targetOf(link.href);
    if (target) parts.set(target, link);
  }
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  if (parts.size < 2) return stop;

  const targets = [...parts.keys()];
  let last: Element | undefined;
  let chosen: { target: Element; at?: number } | undefined;
  const update = () => {
    const current = chosen?.target ?? currentOf(targets);
    if (current === last) return;
    last = current;
    change(current && parts.get(current));
  };

  // Near the end of the page a chosen part may not reach the line. It stays current through the jump to it, and
  // until the page scrolls again.
  for (const [target, link] of parts) {
    const choose = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      chosen = { target };
      update();
    };
    link.addEventListener("click", choose, { signal });
  }
  const scroll = () => {
    if (chosen && (chosen.at === undefined || gliding())) chosen.at = scrollY;
    if (chosen?.at !== scrollY) chosen = undefined;
    update();
  };
  // A key, the scrollbar or going back can leave the page somewhere else than at the chosen part.
  const rest = () => {
    if (chosen) chosen = isAt(chosen.target) ? { ...chosen, at: scrollY } : undefined;
    update();
  };

  update();
  addEventListener("scroll", scroll, { passive: true, signal });
  document.documentElement.addEventListener("glideend", rest, { signal });
  addEventListener("resize", update, { signal });
  // Examples that load late and code that opens move the targets without a scroll.
  const size = new ResizeObserver(update);
  size.observe(document.body);
  signal.addEventListener("abort", () => size.disconnect());
  return stop;
}
