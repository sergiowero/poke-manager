import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the UI runs on Vite and forwards /api to `poke-manager serve --no-browser`.
// The API only accepts same-origin requests, so the Origin header is dropped when proxying.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:5177",
        configure: (proxy) => proxy.on("proxyReq", (request) => request.removeHeader("origin")),
      },
    },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
