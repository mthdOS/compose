import { getCollection, type CollectionEntry } from "astro:content";
import { slugify } from "./headings";

export type Page = CollectionEntry<"pages">;

/** The folders in `src/content`, in reading order, with their headings. */
const GROUPS = {
  foundations: "Foundations",
  typography: "Typography",
  primitives: "Primitives",
} as const;

interface Link {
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

export interface Primitive extends Link {
  description: string;
}

/** The primitives on a page: one for each `##` of a family, or the page itself. The first shares the page's address. */
function primitivesOf(page: Page): Primitive[] {
  const { description, family, title } = page.data;
  const href = `/${slugOf(page)}`;
  if (!family) return [{ title, description, href }];
  const sections = [...(page.body ?? "").matchAll(/^## (.+)\n\n(.+)$/gm)];
  return sections.map(([, name, text], index) => ({
    title: name!,
    description: text!,
    href: index === 0 ? href : `${href}#${slugify(name!)}`,
  }));
}

const DEMOS = Object.keys(import.meta.glob("../demos/*/*.tsx"));

/** Every primitive by name, wherever its page is. Fails when the pages and the folders in `src/demos` don't match. */
export async function listPrimitives(): Promise<Primitive[]> {
  const pages = await listPages("primitives");
  const primitives = pages
    .flatMap(primitivesOf)
    .toSorted((a, b) => a.title.localeCompare(b.title, "en"));
  const names = primitives.map(({ title }) => slugify(title));
  const folders = new Set(DEMOS.map((path) => path.split("/")[2]!));
  for (const name of new Set([...names, ...folders])) {
    const count = names.filter((other) => other === name).length;
    if (count !== 1) throw new Error(`${name} is on ${count} primitive pages. It needs one.`);
    if (!folders.has(name)) throw new Error(`${name} has a page but no folder in src/demos.`);
  }
  return primitives;
}

/** What the search finds: the navigation, with every primitive in place of the pages that hold them. */
export async function listTargets(): Promise<Group[]> {
  const [groups, primitives] = await Promise.all([listGroups(), listPrimitives()]);
  const links = primitives.map(({ title, href }) => ({ title, href }));
  return groups.map((group) => (group.title === GROUPS.primitives ? { ...group, links } : group));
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
