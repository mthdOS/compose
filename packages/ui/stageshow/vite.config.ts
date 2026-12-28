import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, searchForWorkspaceRoot } from "vite-plus";

/** Point the font page at another checkout of @compose/fonts (a worktree mid-rebuild), e.g. COMPOSE_FONTS_DIR=/path/to/packages/fonts. */
const fontsDir = process.env["COMPOSE_FONTS_DIR"];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: fontsDir ? { "@compose/fonts": fontsDir } : {},
  },
  // An outside fonts checkout must be readable by the dev server; otherwise keep Vite's defaults.
  server: fontsDir ? { fs: { allow: [searchForWorkspaceRoot(process.cwd()), fontsDir] } } : {},
  // Pre-bundle React and the other entry deps in one pass, so a late re-optimisation cannot leave
  // react and react-dom/client on different ?v hashes (two copies of React: "Invalid hook call").
  optimizeDeps: {
    // Vite can't tell that the linked icons were rebuilt, and would show the old drawings from its cache.
    force: true,
    include: [
      // Linked source: unbundled it is thousands of module requests, which hangs Firefox.
      "@compose/symbols",
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-dev-runtime",
      "agentation",
    ],
  },
});
