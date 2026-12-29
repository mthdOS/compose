import type { APIRoute, GetStaticPaths } from "astro";
import type { CardText } from "@/components/card";
import { drawCard } from "@/lib/card";
import { HOME } from "@/lib/home";
import { listEntries, slugOf } from "@/lib/pages";

/** The image an app shows for a shared link to each page: `/cards/button.png`, and `/cards/index.png` for the home page. */
export const getStaticPaths = (async () => {
  const entries = await listEntries();
  const cards = entries.flatMap(({ title: section, pages }) =>
    pages.map((page) => {
      const { title, description } = page.data;
      return { params: { name: slugOf(page) }, props: { section, title, description } };
    }),
  );
  return [{ params: { name: "index" }, props: { title: HOME.tagline } }, ...cards];
}) satisfies GetStaticPaths;

export const GET: APIRoute<CardText> = async ({ props }) =>
  new Response(await drawCard(props), { headers: { "Content-Type": "image/png" } });
