import { otherLabel, otherView, pageOf } from "./address";
import { get, set } from "./current";
import { follow } from "./follow";
import { change, prepare } from "./morph";

const all = <T extends HTMLElement>(selector: string) => [
  ...document.querySelectorAll<T>(selector),
];
let stops: (() => void)[] = [];

/** The address as the link has it, such as `/button`, not in full. */
const hrefOf = (link: HTMLAnchorElement) => link.getAttribute("href")!;

/** Makes one link in the sidebar the current one. */
function mark(link: HTMLAnchorElement | undefined) {
  if (link) set(hrefOf(link));
}

/** Points the sidebar and the Markdown link at an address, before or after its page is on screen. */
export function point(to: URL | Location): void {
  const links = all<HTMLAnchorElement>("[data-nav-scroll] a").filter(
    ({ pathname }) => pageOf(pathname) === pageOf(to.pathname),
  );
  // Without a hash, only the scroll tells which part of the page is on screen, and track() follows that.
  if (to.hash !== "" || !links.some((link) => hrefOf(link) === get())) {
    mark(links.find(({ hash }) => hash === to.hash) ?? links.find(({ hash }) => hash === ""));
  }

  for (const link of all<HTMLAnchorElement>("[data-view-link]")) {
    const label = otherLabel(to.pathname);
    link.href = otherView(to.pathname);
    link.ariaLabel = label;
    link.toggleAttribute("data-open", label === "View page");
    const text = link.querySelector<HTMLElement>("[data-view-label]");
    if (text) change(text, label);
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
  const load = () => {
    for (const text of all("[data-view-label]")) void prepare(text);
  };
  for (const link of all("[data-view-link]")) {
    link.addEventListener("pointerenter", load, { once: true });
    link.addEventListener("focus", load, { once: true });
  }
}
