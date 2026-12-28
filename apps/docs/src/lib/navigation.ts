import type { TextMorph } from "torph";
import { otherLabel, otherView, pageOf } from "./address";
import { follow } from "./follow";

const all = <T extends HTMLElement>(selector: string) => [
  ...document.querySelectorAll<T>(selector),
];
const morphs = new Map<HTMLElement, TextMorph>();
let stops: (() => void)[] = [];

/** Moves the ticker into the link, then slides it there from where it was on screen, even halfway through a slide. */
function slide(list: HTMLElement, link: HTMLElement) {
  const ticker = list.querySelector<HTMLElement>("[data-ticker]");
  if (!ticker) return;
  const box = list.getBoundingClientRect();
  // A link scrolled out of the list sends the ticker in from the nearest edge.
  const from = Math.min(Math.max(ticker.getBoundingClientRect().top, box.top - 16), box.bottom);
  ticker.style.transition = "none";
  ticker.style.translate = "none";
  link.prepend(ticker);
  const { bottom, top } = link.getBoundingClientRect();
  if (top < box.top || bottom > box.bottom) list.scrollTop += top - box.top - box.height / 2;
  ticker.style.translate = `0 ${from - ticker.getBoundingClientRect().top}px`;
  // Reading the position makes the browser take it as the start of the slide.
  ticker.getBoundingClientRect();
  ticker.style.transition = "";
  ticker.style.translate = "0 0";
}

/** Marks one link in the sidebar as current and brings the ticker to it. */
function mark(link: HTMLAnchorElement | undefined) {
  const list = document.querySelector<HTMLElement>("[data-nav-scroll]");
  if (!list || !link || link.ariaCurrent) return;
  for (const old of list.querySelectorAll("[aria-current]")) old.removeAttribute("aria-current");
  link.setAttribute("aria-current", link.hash === "" ? "page" : "true");
  slide(list, link);
}

/** Points the sidebar and the Markdown link at an address, before or after its page is on screen. */
export function point(to: URL | Location): void {
  const links = all<HTMLAnchorElement>("[data-nav-scroll] a").filter(
    ({ pathname }) => pageOf(pathname) === pageOf(to.pathname),
  );
  mark(links.find(({ hash }) => hash === to.hash) ?? links.find(({ hash }) => hash === ""));

  for (const link of all<HTMLAnchorElement>("[data-view-link]")) {
    const label = otherLabel(to.pathname);
    link.href = otherView(to.pathname);
    link.ariaLabel = label;
    link.toggleAttribute("data-open", label === "View page");
    const text = link.querySelector<HTMLElement>("[data-view-label]");
    if (!text) continue;
    const morph = morphs.get(text);
    if (morph) morph.update(label);
    else text.textContent = label;
  }
}

/** Follows the scroll in the sidebar, which has two links into the home page, and in the page's outline. */
export function track(): void {
  untrack();
  const outline = all<HTMLAnchorElement>("[data-outline] a");
  stops = [
    follow(all<HTMLAnchorElement>("[data-nav-scroll] a"), mark),
    follow(outline, (current) => {
      for (const link of outline) link.ariaCurrent = link === current ? "true" : null;
    }),
  ];
}

export function untrack(): void {
  for (const stop of stops) stop();
  stops = [];
}

/** Loads the animation of the Markdown link's label once a pointer or the keyboard first reaches the link. */
export function prepareLabels(): void {
  const load = async () => {
    const [{ TextMorph }, { blur }] = await Promise.all([
      import("torph"),
      import("torph/plugins/blur"),
    ]);
    for (const text of all("[data-view-label]")) {
      if (morphs.has(text)) continue;
      const morph = new TextMorph({ element: text, plugins: [blur()] });
      morph.update(text.textContent);
      morphs.set(text, morph);
    }
  };
  for (const link of all("[data-view-link]")) {
    link.addEventListener("pointerenter", () => void load(), { once: true });
    link.addEventListener("focus", () => void load(), { once: true });
  }
}
