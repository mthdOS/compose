import type { View } from "./address";

/** The parts of a view that start with a heading. A page and its Markdown have the same ones in the same order. */
export const sectionsOf = (view: View): Element[] => [
  ...document.querySelectorAll(`main [data-view=${view}] [data-section]`),
];

/** Whether the page is on its way to a section that a link named. lib/glide.ts keeps the attribute. */
export const gliding = (): boolean => "gliding" in document.documentElement.dataset;

/** The room that a link to a section leaves above it, for the bar. */
const insetOf = (root: Element) =>
  Number.parseFloat(getComputedStyle(root).scrollPaddingBlockStart) || 0;

/** Whether the page is where a link to this part leads: with the part at the top, or as near to that as it can scroll. */
export function isAt(part: Element): boolean {
  const root = document.documentElement;
  const top = part.getBoundingClientRect().top + scrollY - insetOf(root);
  const place = Math.min(Math.max(top, 0), root.scrollHeight - root.clientHeight);
  // Browsers round the place they scroll to.
  return Math.abs(place - scrollY) < 2;
}

/** How far to scroll for the start, each section and the end of a view to reach the top of the screen. The view has to be on screen. */
export function measure(view: View): number[] {
  const root = document.documentElement;
  const inset = insetOf(root);
  const sections = sectionsOf(view).map(
    (section) => section.getBoundingClientRect().top + scrollY - inset,
  );
  return [0, ...sections, root.scrollHeight - inset];
}

/** Turns a scroll position in one view into the one that shows the same content in the other, as far into the same section. */
export function carry(top: number, from: number[], to: number[]): number {
  const { clientHeight, scrollHeight } = document.documentElement;
  const next = Math.max(
    from.findIndex((stop) => stop > top),
    1,
  );
  const [start, end] = [from[next - 1]!, from[next]!];
  const share = (top - start) / (end - start);
  const place = to[next - 1]! + share * (to[next]! - to[next - 1]!);
  return Math.round(Math.min(place, scrollHeight - clientHeight));
}
