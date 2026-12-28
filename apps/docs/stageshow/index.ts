import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/**
 * Development only: `/stageshow` frames the live site in a browser window and a phone, and every page gets
 * Agentation, for leaving notes on an element and copying them for an agent. A production build has neither.
 */
export function stageshow(): AstroIntegration {
  return {
    name: "stageshow",
    hooks: {
      "astro:config:setup": ({ command, injectRoute, injectScript }) => {
        if (command !== "dev") return;
        injectRoute({ entrypoint: file("./stage.astro"), pattern: "/stageshow" });
        injectScript("page", `import ${JSON.stringify(file("./notes.tsx"))};`);
      },
    },
  };
}
