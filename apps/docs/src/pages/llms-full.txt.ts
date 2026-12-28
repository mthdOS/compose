import type { APIRoute } from "astro";
import { listFiles } from "@/lib/files";

/** Every page in one file. */
export const GET: APIRoute = async ({ site }) => {
  const files = await listFiles(site!);
  return new Response(`${files.map(({ text }) => text).join("\n\n---\n\n")}\n`);
};
