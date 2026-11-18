import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import { MoveCard, type MoveCardData, type MoveCardVariant } from "./MoveCard";

const tackle: MoveCardData = { name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100 };
const growl: MoveCardData = { name: "Gruñido", type: 0, typeName: "Normal", pp: 40, category: 0, power: 0, accuracy: 100 };
const swift: MoveCardData = { name: "Rapidez", type: 0, typeName: "Normal", pp: 20, category: 2, power: 60, accuracy: null };

const draw = (language: Language, move: MoveCardData, variant?: MoveCardVariant, empty?: boolean) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <MoveCard move={move} variant={variant} empty={empty} />
    </I18nContext.Provider>,
  );

describe("ficha de movimiento completa", () => {
  test("un movimiento físico muestra nombre completo, tipo, categoría, potencia, precisión y PP", () => {
    const html = draw("es", tackle);
    expect(html).toContain(">Placaje<");
    expect(html).toContain(">Normal<");
    expect(html).toContain(">Físico<");
    expect(html).toContain(">40<");
    expect(html).toContain(">100%<");
    expect(html).toContain(">35 PP<");
  });

  test("un movimiento de estado muestra potencia «—» y uno que nunca falla muestra precisión «—», nunca 0", () => {
    const status = draw("es", growl);
    expect(status).toContain(">Estado<");
    expect(status).toContain('class="move-power" title="Potencia">—<');
    expect(status).not.toContain(">0<");
    const sure = draw("es", swift);
    expect(sure).toContain('class="move-accuracy" title="Precisión">—<');
    expect(sure).not.toContain(">0%<");
  });

  test("un nombre largo con los dos idiomas se muestra entero, sin recortarlo", () => {
    const html = draw("es", { ...tackle, name: "Hyper Beam (Hiper Rayo)" });
    expect(html).toContain(">Hyper Beam (Hiper Rayo)<");
    expect(html).not.toContain("…");
    expect(html).not.toContain("...");
  });

  test("en inglés la categoría y los textos salen en inglés", () => {
    const html = draw("en", tackle);
    expect(html).toContain(">Physical<");
    expect(html).not.toContain(">Físico<");
    expect(html).toContain('title="Power"');
  });
});

describe("ficha de movimiento compacta", () => {
  test("muestra nombre y tipo pero no categoría, potencia, precisión ni PP", () => {
    const html = draw("es", tackle, "compact");
    expect(html).toContain(">Placaje<");
    expect(html).toContain(">Normal<");
    expect(html).not.toContain("move-category");
    expect(html).not.toContain("move-power");
    expect(html).not.toContain("move-accuracy");
    expect(html).not.toContain("PP");
    expect(html).not.toContain(">Físico<");
  });
});

describe("ficha del movimiento vacío", () => {
  test("muestra «—» sin tipo, categoría, potencia ni precisión, en ambas variantes", () => {
    const empty: MoveCardData = { name: "—", type: 0, typeName: "", pp: 0, category: 0, power: 0, accuracy: null };
    for (const variant of ["full", "compact"] as const) {
      const html = draw("es", empty, variant, true);
      expect(html).toContain(">—<");
      expect(html).not.toContain("type-badge");
      expect(html).not.toContain("move-stats");
      expect(html).not.toContain("move-category");
      expect(html).not.toContain("PP");
    }
  });

  test("aunque el movimiento traiga datos, marcado como vacío no los dibuja", () => {
    const html = draw("es", tackle, "full", true);
    expect(html).not.toContain("Normal");
    expect(html).not.toContain(">40<");
  });
});
