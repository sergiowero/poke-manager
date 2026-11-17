import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { translate } from "../i18n";
import { DangerPill } from "./DangerPill";

const es = (key: string, params?: Record<string, string | number>) => translate("es", key, params);

describe("danger pill", () => {
  test("exposes its explanation with an image role so assistive tech announces it", () => {
    const html = renderToStaticMarkup(<DangerPill defenseFactor={4} t={es} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Recibe ×4 de daño');
    expect(html).toContain("Recibe ×4");
  });

  test("renders nothing below ×2", () => {
    expect(renderToStaticMarkup(<DangerPill defenseFactor={1} t={es} />)).toBe("");
  });
});
