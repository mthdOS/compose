/** A page and its Markdown are one document, with one of them hidden. The address says which: `/button` or `/button/markdown`. */
export type View = "page" | "markdown";

const MARKDOWN = /\/markdown\/?$/;

export const viewOf = (pathname: string): View => (MARKDOWN.test(pathname) ? "markdown" : "page");

/** A page's own address, from that or from the address of its Markdown. */
export const pageOf = (pathname: string): string =>
  pathname.replace(MARKDOWN, "").replace(/\/$/, "") || "/";

/** The address that shows the other view of the same page. */
export function otherView(pathname: string): string {
  const page = pageOf(pathname);
  if (viewOf(pathname) === "markdown") return page;
  return `${page === "/" ? "" : page}/markdown`;
}

/** What the link to the other view says. */
export const otherLabel = (pathname: string): string =>
  viewOf(pathname) === "markdown" ? "View page" : "View Markdown";
