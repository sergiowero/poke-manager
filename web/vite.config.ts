import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { apiProxyTarget } from "./apiProxy";

declare const process: { env: Record<string, string | undefined> };

// In development the UI runs on Vite and forwards /api to `poke-manager serve` (`serve --dev` starts both and sets POKE_MANAGER_API_PORT).
// The API only accepts same-origin requests, so the Origin header is dropped when proxying.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: apiProxyTarget(process.env),
        configure: (proxy) => proxy.on("proxyReq", (request) => request.removeHeader("origin")),
      },
    },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
