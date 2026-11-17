import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { catalogs, type Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { MoveStats } from "../types";
import { MoveStatsInfo } from "./MoveStatsInfo";

const draw = (language: Language, stats: MoveStats) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <MoveStatsInfo {...stats} />
    </I18nContext.Provider>,
  );

const cells = (html: string) => [...html.matchAll(/<span class="move-(?:category|power|accuracy)[^"]*"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);

describe("categoría, potencia y precisión de un movimiento", () => {
  test("un movimiento físico de potencia 40 y precisión 100 en español", () => {
    expect(cells(draw("es", { category: 1, power: 40, accuracy: 100 }))).toEqual(["Físico", "40", "100%"]);
  });

  test("un movimiento de estado sin precisión en inglés muestra Status y dos guiones", () => {
    expect(cells(draw("en", { category: 0, power: 0, accuracy: null }))).toEqual(["Status", "—", "—"]);
  });

  test("un movimiento de estado nunca muestra potencia numérica aunque llegue una", () => {
    expect(cells(draw("es", { category: 0, power: 40, accuracy: 60 }))).toEqual(["Estado", "—", "60%"]);
  });

  test("una precisión ausente se ve «—», nunca 0%", () => {
    const html = draw("es", { category: 2, power: 60, accuracy: null });
    expect(cells(html)).toEqual(["Especial", "60", "—"]);
    expect(html).not.toContain("0%");
  });

  test("las categorías se ven traducidas en español y en inglés, sin claves sin traducir", () => {
    const es = ([0, 1, 2] as const).flatMap((category) => cells(draw("es", { category, power: 50, accuracy: 90 })).slice(0, 1));
    const en = ([0, 1, 2] as const).flatMap((category) => cells(draw("en", { category, power: 50, accuracy: 90 })).slice(0, 1));
    expect(es).toEqual(["Estado", "Físico", "Especial"]);
    expect(en).toEqual(["Status", "Physical", "Special"]);
    for (const language of ["es", "en"] as const)
      for (const category of [0, 1, 2]) expect(catalogs[language][`moves.category.${category}`]).toBeTruthy();
  });
});
