import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { processor } from "./src/lib/highlight";
import { stageshow } from "./stageshow";

export default defineConfig({
  // The public address, for canonical links and shared links. design.method.computer redirects here.
  site: "https://compose.method.computer",
  integrations: [react(), mdx(), stageshow()],
  markdown: {
    processor,
    // The processor highlights code itself.
    syntaxHighlight: false,
  },
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  trailingSlash: "ignore",
  vite: {
    plugins: [tailwindcss()],
    resolve: { dedupe: ["react", "react-dom"] },
    optimizeDeps: {
      // Vite can't tell that the linked icons were rebuilt, and would show the old ones from its cache.
      force: true,
      // Every island is scanned at start-up. A dependency found later would reload the page mid-visit.
      entries: ["src/components/*.tsx", "src/demos/*/*.tsx", "stageshow/*.tsx"],
      include: [
        // Linked source of thousands of modules: bundled once, instead of one request per icon.
        "@compose/symbols/unicode",
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-dev-runtime",
        "agentation",
        // What `astro:transitions/client` stands for.
        "astro/virtual-modules/transitions-events.js",
        "astro/virtual-modules/transitions-router.js",
        "astro/virtual-modules/transitions-swap-functions.js",
        "astro/virtual-modules/transitions-types.js",
      ],
    },
  },
});
