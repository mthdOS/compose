import { HOME } from "./home";
import { homeMarkdown, pageMarkdown } from "./markdown";
import { listEntries, listPrimitives, slugOf } from "./pages";

/** A page as a Markdown file at `/<name>.md`, for coding agents. */
export interface File {
  name: string;
  title: string;
  description: string;
  /** The heading it is listed under. */
  group: string;
  text: string;
}

const START = "Start";

/** The address of a page's Markdown file. */
const addressOf = (name: string, site: URL): string => new URL(`/${name}.md`, site).href;

/** Points links to other pages at their Markdown files, in full, so they work wherever the text is read. */
const withFullLinks = (text: string, site: URL): string =>
  text.replace(
    /\]\(\/([a-z0-9-]*)(#[^)]*)?\)/g,
    (_, name: string, hash = "") => `](${addressOf(name || "index", site)}${hash})`,
  );

/** Every page as a file, in reading order. */
export async function listFiles(site: URL): Promise<File[]> {
  const entries = await listEntries();
  const files = [
    {
      name: "index",
      title: "Introduction",
      description: "What Compose has, and how to install it.",
      group: START,
      text: await homeMarkdown(),
    },
    ...entries.flatMap(({ title: group, pages }) =>
      pages.map((page) => ({
        name: slugOf(page),
        title: page.data.title,
        description: page.data.description,
        group,
        text: pageMarkdown(page),
      })),
    ),
  ];
  return files.map((file) => ({ ...file, text: withFullLinks(file.text, site) }));
}

/** The list of every file, in the format of llmstxt.org. */
export async function listing(site: URL): Promise<string> {
  const files = await listFiles(site);
  const primitives = (await listPrimitives()).map(
    ({ title, href, description }) => `- [${title}](${href}): ${description}`,
  );
  const groups = new Set(files.map(({ group }) => group));
  return [
    `# Compose`,
    `> ${HOME.title}. ${HOME.lead}`,
    HOME.install.lead,
    [
      "- Import a primitive from `@mthd/compose`, or from its own path, `@mthd/compose/<name>`. The name is the primitive's in kebab-case, such as `number-field`. The path loads faster in development, because the bundler reads one file instead of all of them.",
      "- Icons are in `@mthd/symbols`, which you install yourself. Any React icon works.",
      "- Some primitives share a page. The link ends in the heading to read there.",
      "- Colour, spacing and motion come from tokens. Use `bg-card` or `text-muted-foreground`, never a hex value.",
      "- The pages show examples, not every prop. For those, read `node_modules/@mthd/compose/dist/components/<name>.d.ts`.",
    ].join("\n"),
    ...[...groups].map((heading) => {
      if (heading === "Primitives") {
        return `## ${heading}\n\n${withFullLinks(primitives.join("\n"), site)}`;
      }
      const links = files
        .filter(({ group }) => group === heading)
        .map(
          ({ name, title, description }) =>
            `- [${title}](${addressOf(name, site)}): ${description}`,
        );
      return `## ${heading}\n\n${links.join("\n")}`;
    }),
    `## Optional\n\n- [Every page in one file](${new URL("/llms-full.txt", site).href}): For a tool that can't follow links.`,
  ].join("\n\n");
}
