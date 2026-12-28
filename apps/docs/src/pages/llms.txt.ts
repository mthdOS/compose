import type { APIRoute } from "astro";
import { listing } from "@/lib/files";

/** A list of every page for coding agents, in the format of llmstxt.org. */
export const GET: APIRoute = async ({ site }) => new Response(`${await listing(site!)}\n`);
