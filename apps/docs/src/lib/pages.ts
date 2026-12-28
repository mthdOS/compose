import { getCollection, type CollectionEntry } from "astro:content";

export type Page = CollectionEntry<"pages">;

/** The folders in `src/content`, in reading order, with their headings. */
const GROUPS = {
  foundations: "Foundations",
  typography: "Typography",
  primitives: "Primitives",
} as const;

export interface Link {
  title: string;
  href: string;
}

export interface Group {
  title: string;
  links: Link[];
}

export const slugOf = (page: Page): string => page.id.split("/")[1]!;

export async function listPages(folder: keyof typeof GROUPS): Promise<Page[]> {
  const pages = await getCollection("pages", ({ id }) => id.startsWith(`${folder}/`));
  return pages.toSorted(
    (a, b) =>
      (a.data.order ?? Infinity) - (b.data.order ?? Infinity) ||
      a.data.title.localeCompare(b.data.title, "en"),
  );
}

/** Every group with its pages, in reading order. */
export async function listEntries(): Promise<{ title: string; pages: Page[] }[]> {
  const folders = Object.keys(GROUPS) as (keyof typeof GROUPS)[];
  return Promise.all(
    folders.map(async (folder) => ({ title: GROUPS[folder], pages: await listPages(folder) })),
  );
}

/** The navigation: the home page, then every group. */
export async function listGroups(): Promise<Group[]> {
  const entries = await listEntries();
  return [
    {
      title: "Start",
      links: [
        { title: "Introduction", href: "/" },
        { title: "Installation", href: "/#install" },
      ],
    },
    ...entries.map(({ title, pages }) => ({
      title,
      links: pages.map((page) => ({ title: page.data.title, href: `/${slugOf(page)}` })),
    })),
  ];
}
