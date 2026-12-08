import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom"] },
  // Pre-bundle React and the other entry deps in one pass, so a late re-optimisation cannot leave
  // react and react-dom/client on different ?v hashes (two copies of React: "Invalid hook call").
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client", "react/jsx-dev-runtime", "agentation"],
  },
});
