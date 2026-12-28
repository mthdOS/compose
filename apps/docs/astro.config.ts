import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { stageshow } from "./stageshow";

export default defineConfig({
  // The main address. The site is also at design.method.computer, and its pages name this one as the original.
  site: "https://compose.method.computer",
  integrations: [react(), mdx(), stageshow()],
  markdown: { shikiConfig: { theme: "css-variables" } },
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  trailingSlash: "ignore",
  vite: {
    plugins: [tailwindcss()],
    resolve: { dedupe: ["react", "react-dom"] },
    optimizeDeps: {
      // Every island is scanned at start-up. A dependency found later would reload the page mid-visit.
      entries: ["src/components/*.tsx", "src/demos/*/*.tsx", "stageshow/*.tsx"],
      include: [
        // Linked source of thousands of modules: bundled once, instead of one request per icon.
        "@compose/symbols",
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-dev-runtime",
        "agentation",
      ],
    },
  },
});
