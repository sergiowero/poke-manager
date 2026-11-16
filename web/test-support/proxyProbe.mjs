// Boots Vite with the real vite.config.ts in front of a stub API and prints what the API receives
// for a POST to /api through the proxy. Runs under node (as `bun run dev` does): Bun's http
// compatibility layer does not support Vite's proxy. Usage: node proxyProbe.mjs <origin-header>
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

const origin = process.argv[2];
let received;
const api = createHttpServer((request, response) => {
  received = { origin: request.headers.origin ?? null, host: request.headers.host };
  response.end("ok");
});
await new Promise((resolve) => api.listen(0, "localhost", resolve));
process.env.POKE_MANAGER_API_PORT = String(api.address().port);

const vite = await createServer({ configFile: "vite.config.ts", server: { port: 5900 + (process.pid % 90), strictPort: false, host: "localhost" }, logLevel: "silent" });
await vite.listen();
const viteHost = `localhost:${vite.httpServer.address().port}`;
try {
  const response = await fetch(`http://${viteHost}/api/games`, { method: "POST", headers: origin ? { origin } : {} });
  console.log(JSON.stringify({ status: response.status, viteHost, received }));
} finally {
  await vite.close();
  api.close();
}
