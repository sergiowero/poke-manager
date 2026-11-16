import { describe, expect, test } from "bun:test";

type Probe = { status: number; viteHost: string; received: { origin: string | null; host: string } };

async function probe(origin?: string): Promise<Probe> {
  const child = Bun.spawn(["node", "test-support/proxyProbe.mjs", ...(origin ? [origin] : [])], { cwd: import.meta.dir, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(`proxy probe failed (${code}): ${err}`);
  return JSON.parse(out);
}

// The API only accepts same-origin requests by comparing Origin with Host, so the proxy must hand it both untouched.
describe("the /api proxy of the Vite dev server", () => {
  test("forwards the browser's Origin so the API can keep rejecting other origins", async () => {
    const result = await probe("https://evil.example");

    expect(result.status).toBe(200);
    expect(result.received.origin).toBe("https://evil.example");
  });

  test("forwards the page's own origin together with the Vite host", async () => {
    const first = await probe("http://localhost:5173");

    expect(first.received.origin).toBe("http://localhost:5173");
    expect(first.received.host).toBe(first.viteHost);
  });

  test("does not invent an Origin when the browser sent none", async () => {
    expect((await probe()).received.origin).toBeNull();
  });
});
