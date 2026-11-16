import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { apiProxyTarget } from "./apiProxy";

declare const process: { env: Record<string, string | undefined> };

// In development the UI runs on Vite and forwards /api to `poke-manager serve` (`serve --dev` starts both and sets POKE_MANAGER_API_PORT).
// Host and Origin reach the API untouched: it compares them to accept only requests from the page it was opened from.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": { target: apiProxyTarget(process.env) } },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
