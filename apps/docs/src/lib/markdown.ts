import { demoSource } from "./demos";
import { HOME } from "./home";
import { listPrimitives, type Page } from "./pages";
import { SECTIONS } from "./symbols";
import { SHADES, SHADOWS } from "./tokens";

const fence = (lang: string, code: string): string => `\`\`\`${lang}\n${code}\n\`\`\``;
const shades = SHADES.map(({ ink, token, role }) => `- ${ink}%: \`${token}\`. ${role}.`).join("\n");
const shadows = SHADOWS.map(({ name, utility }) => `- ${name}: \`${utility}\``).join("\n");

const symbols = SECTIONS.map(
  ({ title, symbols }) =>
    `### ${title}\n\n${symbols.map(({ name, hex }) => `- \`${name}\`: U+${hex}`).join("\n")}`,
).join("\n\n");

/** What each component in the MDX becomes. A component without a rule fails the build. */
const RULES: [RegExp, string | ((...match: string[]) => string)][] = [
  // Only the page's own imports, not the ones in its code blocks.
  [/^import .+ from "@\/.+";\n/gm, ""],
  [
    /<Demo source="([^"]+)"[^>]*>[\s\S]*?<\/Demo>/g,
    (_, source) => fence("tsx", demoSource(source!)),
  ],
  [
    / *<Sample\s+name="([^"]+)"\s+code="([^"]*)"[^>]*>[\s\S]*?<\/Sample>/g,
    (_, name, code) => (code ? `- ${name}: \`${code}\`` : `- ${name}`),
  ],
  [
    /<Swatches\s+colours=\{\{([\s\S]*?)\}\}\s*\/>/g,
    (_, colours) => colours!.trim().replace(/^\s*"?([^":]+)"?: "([^"]+)",?$/gm, "- $1: `$2`"),
  ],
  [/<Shades \/>/g, shades],
  [/<Shadows \/>/g, shadows],
  [/<Symbols \/>/g, symbols],
  [
    /<Install package="([^"]+)"(?: styles='([^']+)')? \/>/g,
    (_, name, styles) => {
      const command = fence("bash", `npm install ${name}`);
      return styles ? `${command}\n\n${fence("css", styles)}` : command;
    },
  ],
  [/<Brand(?: mark)? \/>/g, ""],
  [/^<\/?div>\n/gm, ""],
];

/** A page as plain Markdown, with every demo as its source. */
export function pageMarkdown({ id, body = "", data }: Page): string {
  const text = RULES.reduce(
    (result, [pattern, to]) => result.replace(pattern, to as string),
    `${body}\n`,
  );
  const unknown = text.replace(/```[\s\S]*?```/g, "").match(/<[A-Z]\w*/);
  if (unknown)
    throw new Error(`${id}.mdx uses ${unknown[0]}>, which has no rule in src/lib/markdown.ts.`);
  return `# ${data.title}\n\n${data.description}\n\n${text}`.replace(/\n{3,}/g, "\n\n").trim();
}

/** The home page as plain Markdown. */
export async function homeMarkdown(): Promise<string> {
  const { title, lead, primitives, typography, colour, install } = HOME;
  const all = await listPrimitives();
  return [
    `# ${title}`,
    lead,
    `## ${primitives.title}`,
    all.map(({ title, href, description }) => `- [${title}](${href}): ${description}`).join("\n"),
    `## ${typography.title}`,
    typography.lead,
    typography.faces.map(({ name, utility }) => `- ${name}: \`${utility}\``).join("\n"),
    `## ${colour.title}`,
    colour.lead,
    shades,
    `## ${install.title}`,
    install.lead,
    fence("bash", `npm install ${install.package}`),
    fence("css", install.styles),
    fence("tsx", install.component),
  ].join("\n\n");
}
