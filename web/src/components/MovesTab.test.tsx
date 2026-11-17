import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { translate, type Language, type MessageKey, type Params } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import { moveOptionsFor } from "../moveStats";
import type { Meta, MoveOption, MoveSlot, PokemonDetail } from "../types";
import { MovesTab } from "./PokemonEditor";

const tackle: MoveOption = { id: 33, name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: null };
const growl: MoveOption = { id: 45, name: "Gruñido", type: 0, typeName: "Normal", pp: 40, category: 0, power: 0, accuracy: 100, helpUrl: null };
const swift: MoveOption = { id: 129, name: "Rapidez", type: 0, typeName: "Normal", pp: 20, category: 2, power: 60, accuracy: null, helpUrl: null };
const none: MoveOption = { id: 0, name: "—", type: 0, typeName: "", pp: 0, category: 0, power: 0, accuracy: null, helpUrl: null };

const slot = (option: MoveOption, ppUps = 0): MoveSlot => ({
  move: option.id, name: option.name, type: option.type, typeName: option.typeName, pp: option.pp, ppUps, maxPp: option.pp,
  category: option.category, power: option.power, accuracy: option.accuracy, helpUrl: null,
});

const meta = { moves: [none, tackle, growl, swift] } as Meta;
const pk = {
  summary: { species: 25, level: 20 },
  moves: [slot(tackle), slot(swift), slot(none), slot(none)],
  relearnMoves: [],
  learnset: { levelUp: [], machines: [] },
} as unknown as PokemonDetail;

const draw = (language: Language) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <MovesTab pk={pk} meta={meta} draft={{}} patch={() => {}} />
    </I18nContext.Provider>,
  );

const rows = (html: string) => html.split('<div class="move-row"').slice(1);

describe("pestaña Movimientos: huecos equipados", () => {
  test("un hueco con un movimiento físico de potencia 40 y precisión 100 muestra tipo, Físico, 40, 100% y conserva Más PP", () => {
    const [first] = rows(draw("es"));
    expect(first).toContain("Normal");
    expect(first).toContain(">Físico<");
    expect(first).toContain(">40<");
    expect(first).toContain(">100%<");
    expect(first).toContain("Más PP");
  });

  test("un movimiento que nunca falla muestra la precisión «—»", () => {
    const second = rows(draw("es"))[1];
    expect(second).toContain(">Especial<");
    expect(second).toContain(">60<");
    expect(second).toContain(">—<");
  });

  test("el hueco vacío no muestra categoría, potencia ni precisión, pero conserva el hueco de la columna", () => {
    const [, , empty] = rows(draw("es"));
    expect(empty).not.toContain("move-stats");
    expect(empty).not.toContain("move-category");
    expect(empty).toContain("Más PP");
  });

  test("en inglés la categoría se ve traducida", () => {
    expect(rows(draw("en"))[0]).toContain(">Physical<");
    expect(rows(draw("en"))[0]).not.toContain(">Físico<");
  });
});

describe("selector de movimientos: detalle de cada opción", () => {
  const translator = (language: Language) => (key: MessageKey, params?: Params) => translate(language, key, params);

  test("cada opción no vacía incluye tipo, PP, categoría, potencia y precisión", () => {
    const options = moveOptionsFor(meta.moves, translator("es"));
    expect(options.find((o) => o.id === 33)?.detail).toBe("Normal · 35 PP · Físico · Pot. 40 · Prec. 100%");
    expect(options.find((o) => o.id === 45)?.detail).toBe("Normal · 40 PP · Estado · Pot. — · Prec. 100%");
    expect(options.find((o) => o.id === 129)?.detail).toBe("Normal · 20 PP · Especial · Pot. 60 · Prec. —");
  });

  test("en inglés el detalle sale en inglés", () => {
    expect(moveOptionsFor(meta.moves, translator("en")).find((o) => o.id === 33)?.detail).toBe("Normal · 35 PP · Physical · Pow. 40 · Acc. 100%");
  });

  test("la opción «—» no tiene detalle", () => {
    expect(moveOptionsFor(meta.moves, translator("es")).find((o) => o.id === 0)?.detail).toBeUndefined();
  });
});
