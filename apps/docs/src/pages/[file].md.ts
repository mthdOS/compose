import type { APIRoute, GetStaticPaths } from "astro";
import { listFiles } from "@/lib/files";

/** Each page as a Markdown file: `/button.md`, and `/index.md` for the home page. */
export const getStaticPaths = (async () => {
  const files = await listFiles(new URL(import.meta.env.SITE));
  return files.map(({ name, text }) => ({ params: { file: name }, props: { text } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ text: string }> = ({ props }) => new Response(`${props.text}\n`);
