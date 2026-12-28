import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

/** The tests in tests/browser, run in all three engines. The rest of tests/ runs in jsdom (vite.config.ts). */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom"] },
  // Bundle every dependency up front: one found mid-run reloads the page and fails the tests in it. The
  // icons are linked source, so Vite would serve them as thousands of modules, which hangs Firefox.
  optimizeDeps: {
    // Rescan every run: a cached scan misses packages that a test has started importing since.
    force: true,
    entries: ["tests/browser/**/*.{ts,tsx}"],
    include: [
      "@compose/symbols/unicode",
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-dev-runtime",
    ],
  },
  test: {
    include: ["tests/browser/**/*.test.tsx"],
    setupFiles: ["./tests/browser/setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      screenshotFailures: false,
      viewport: { width: 1024, height: 768 },
      instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
    },
  },
});
