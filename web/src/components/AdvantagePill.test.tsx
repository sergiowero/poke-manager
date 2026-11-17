import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { translate } from "../i18n";
import type { MessageKey, Params } from "../i18n";
import { AdvantagePill } from "./AdvantagePill";

const es = (key: MessageKey, params?: Params) => translate("es", key, params);
const en = (key: MessageKey, params?: Params) => translate("en", key, params);

describe("advantage pill", () => {
  test("a ×2 best move shows a green pill with an image role and an explanation", () => {
    const html = renderToStaticMarkup(<AdvantagePill bestMove={{ effectiveness: 2 }} t={es} />);
    expect(html).toContain('class="advantage-pill"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Pega ×2');
    expect(html).toContain(">Pega ×2<");
  });

  test("a ×4 best move shows ×4", () => {
    expect(renderToStaticMarkup(<AdvantagePill bestMove={{ effectiveness: 4 }} t={es} />)).toContain(">Pega ×4<");
  });

  test("speaks English", () => {
    const html = renderToStaticMarkup(<AdvantagePill bestMove={{ effectiveness: 2 }} t={en} />);
    expect(html).toContain(">Hits ×2<");
    expect(html).toContain("super effectively");
  });

  test("renders nothing at ×1 or below, or without a damaging move", () => {
    for (const effectiveness of [1, 0.5, 0]) expect(renderToStaticMarkup(<AdvantagePill bestMove={{ effectiveness }} t={es} />)).toBe("");
    expect(renderToStaticMarkup(<AdvantagePill bestMove={null} t={es} />)).toBe("");
  });
});
