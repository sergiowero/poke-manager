import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";

const here = import.meta.dir;
const faviconPath = join(here, "public", "favicon.svg");

describe("web editor favicon", () => {
  test("index.html declares exactly one icon link, an SVG pointing at /favicon.svg", () => {
    const html = readFileSync(join(here, "index.html"), "utf8");
    const head = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
    const icons = [...head.matchAll(/<link\b[^>]*>/gi)]
      .map((m) => m[0])
      .filter((tag) => /\brel\s*=\s*["'](?:shortcut )?icon["']/i.test(tag));

    expect(icons).toHaveLength(1);
    expect(icons[0]).toMatch(/\btype\s*=\s*["']image\/svg\+xml["']/i);
    expect(icons[0]).toMatch(/\bhref\s*=\s*["']\/favicon\.svg["']/i);
  });

  test("favicon.svg is an original self-contained SVG with namespace and viewBox", () => {
    expect(existsSync(faviconPath)).toBe(true);
    const svg = readFileSync(faviconPath, "utf8");

    expect(svg).toMatch(/<svg\b[^>]*\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/);
    expect(svg).toMatch(/<svg\b[^>]*\bviewBox\s*=\s*["'][^"']+["']/);
    expect(svg).not.toMatch(/<image\b/i);
    expect(svg).not.toMatch(/data:image/i);
    // The only allowed URL is the SVG namespace declaration itself.
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(/https?:\/\//i);
  });

  test("the production build emits favicon.svg at the root of the output with the same content", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "poke-manager-favicon-"));
    try {
      await build({
        root: here,
        logLevel: "silent",
        build: { outDir, emptyOutDir: true },
      });

      const emitted = join(outDir, "favicon.svg");
      expect(existsSync(emitted)).toBe(true);
      expect(readFileSync(emitted, "utf8")).toBe(readFileSync(faviconPath, "utf8"));
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
