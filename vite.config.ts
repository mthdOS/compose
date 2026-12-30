import { defineConfig } from "vite-plus";

// Written by tools, or kept byte-for-byte: never formatted or linted.
const generated = [
  "**/CHANGELOG.md",
  "**/LICENSE*",
  "**/OFL.txt",
  "**/AGENTS.md",
  "apps/docs/src/lib/glyphs.json",
  "packages/fonts/sources/**",
  "packages/symbols/icons-data/**",
  "packages/symbols/icons-svg/**",
  "packages/symbols/src/**",
  "packages/symbols/audit-baseline.json",
  "packages/symbols/scripts/lucide/mapping.ts",
  // Stageshow's kit is third-party source kept as shipped (single quotes, no semicolons).
  "packages/ui/stageshow/kit/**",
];

export default defineConfig({
  fmt: {
    // Formatting Astro adds line breaks inside links, which can change the spacing on a page.
    ignorePatterns: [...generated, "**/*.astro"],
  },
  lint: {
    ignorePatterns: generated,
    plugins: ["typescript", "import", "unicorn", "react"],
    categories: { correctness: "error" },
    rules: {
      "import/no-cycle": "error",
      "import/no-duplicates": "warn",
      "typescript/no-explicit-any": "warn",
      // React Compiler diagnostics that existing components still trip.
      "react/immutability": "warn",
      "react/refs": "warn",
      "react/set-state-in-effect": "warn",
    },
  },
});
