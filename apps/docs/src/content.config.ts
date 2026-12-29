import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

/** One MDX file per page. Its folder is its group in the navigation, and its file name is its URL. */
const pages = defineCollection({
  loader: glob({ base: "./src/content", pattern: "*/*.mdx" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    /** Position in the group. Pages without one sort by title. */
    order: z.number().optional(),
    /** Set on a page that covers several primitives, one per `##`. The first paragraph under each describes it. */
    family: z.boolean().default(false),
  }),
});

export const collections = { pages };
