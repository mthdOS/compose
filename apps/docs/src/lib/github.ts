import { version } from "../../../../packages/ui/package.json";

const REPOSITORY = "mthdOS/compose";
const compact = new Intl.NumberFormat("en", { maximumFractionDigits: 1, notation: "compact" });

/** Asks GitHub about the repository. Without an answer the footer leaves that part out, so the site still builds. */
async function ask(path = ""): Promise<Record<string, unknown> | undefined> {
  const token = process.env.GITHUB_TOKEN;
  try {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return (await response.json()) as Record<string, unknown>;
    // A release that isn't on GitHub yet has no tag there.
    if (response.status !== 404)
      console.warn(`GitHub answered ${response.status} for ${path || "/"}.`);
  } catch (error) {
    console.warn(`GitHub didn't answer for ${path || "/"}: ${String(error)}.`);
  }
  return undefined;
}

const tag = `v${version}`;
const href = `https://github.com/${REPOSITORY}`;
const [repository, release] = await Promise.all([ask(), ask(`/git/ref/tags/${tag}`)]);
const stars = repository?.stargazers_count;

/** The repository on GitHub, read once when the site is built. */
export const github = {
  href,
  version: tag,
  /** The release's page. Missing until GitHub has its tag. */
  release: release && `${href}/releases/tag/${tag}`,
  /** Shortened from a thousand, as in `1.2k`. Missing when GitHub didn't give the number. */
  stars: typeof stars === "number" ? compact.format(stars).toLowerCase() : undefined,
};
