import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DangerPill } from "./DangerPill";

describe("danger pill", () => {
  test("exposes its explanation with an image role so assistive tech announces it", () => {
    const html = renderToStaticMarkup(<DangerPill defenseFactor={4} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Recibe ×4 de daño');
    expect(html).toContain("Recibe ×4");
  });

  test("renders nothing below ×2", () => {
    expect(renderToStaticMarkup(<DangerPill defenseFactor={1} />)).toBe("");
  });
});
