import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { click, fakeContainer, installFakeDom, pressKey, typeInto, type FakeNode } from "../fakeDom";
import { translate, type Language, type MessageKey, type Params } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import { moveOptionsFor } from "../moveStats";
import type { Meta, MoveOption, MoveSlot, PokemonDetail, PokemonEdit } from "../types";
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

describe("pestaña Movimientos: un selector de movimientos por hueco", () => {
  test("los 4 huecos usan el selector con la ficha completa de su movimiento, junto a Más PP", () => {
    const [first, second, emptyA, emptyB] = rows(draw("es"));
    for (const row of [first, second, emptyA, emptyB]) {
      expect(row).toContain("picker move-selector");
      expect(row).toContain("Más PP");
    }
    expect(first).toContain('aria-label="Movimiento 1"');
    expect(first).toContain("move-card-full");
    for (const text of ["Placaje", "Normal", ">Físico<", ">40<", ">100%<", ">35 PP<"]) expect(first).toContain(text);
    expect(second).toContain("Rapidez");
    expect(second).toContain(">Especial<");
  });

  test("Más PP está deshabilitado en los huecos vacíos y activo en los ocupados", () => {
    const [first, second, emptyA, emptyB] = rows(draw("es"));
    expect(emptyA).toMatch(/<select[^>]*disabled/);
    expect(emptyB).toMatch(/<select[^>]*disabled/);
    expect(first).not.toMatch(/<select[^>]*disabled/);
    expect(second).not.toMatch(/<select[^>]*disabled/);
  });

  test("el hueco vacío muestra «—» sin tipo ni estadísticas", () => {
    const [, , empty] = rows(draw("es"));
    expect(empty).toContain(">—<");
    expect(empty).not.toContain("type-badge");
  });

  test("el enlace de ayuda del movimiento equipado sigue junto al hueco", () => {
    const withHelp = { ...tackle, helpUrl: "https://help/33" };
    const html = renderToStaticMarkup(
      <I18nContext.Provider value={makeI18n("es", async () => {})}>
        <MovesTab pk={{ ...pk, moves: [{ ...slot(withHelp), helpUrl: withHelp.helpUrl }, slot(none), slot(none), slot(none)] } as unknown as PokemonDetail} meta={{ moves: [none, withHelp] } as Meta} draft={{}} patch={() => {}} />
      </I18nContext.Provider>,
    );
    expect(rows(html)[0]).toContain('href="https://help/33"');
  });
});

describe("pestaña Movimientos montada de verdad", () => {
  let restore = () => {};
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());

  const relearnPk = { ...pk, relearnMoves: [slot(tackle), slot(none)] } as unknown as PokemonDetail;
  const mount = (detail: PokemonDetail) => {
    const patches: PokemonEdit[] = [];
    const container = fakeContainer();
    const root = createRoot(container as never);
    act(() => {
      root.render(
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <MovesTab pk={detail} meta={meta} draft={{}} patch={(edit) => patches.push(edit)} />
        </I18nContext.Provider>,
      );
    });
    const selector = (label: string) => container.querySelectorAll("button").find((b) => b.getAttribute("aria-label") === label) as FakeNode;
    const options = () => container.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option");
    return { container, patches, selector, options };
  };

  test("elegir una opción con clic en el hueco 2 emite patch({ moves }) con el id solo en esa posición y cierra el desplegable", () => {
    const view = mount(pk);
    act(() => click(view.container, view.selector("Movimiento 2")));
    act(() => click(view.container, view.options().find((o) => o.text.includes("Gruñido")) as FakeNode));
    expect(view.patches).toEqual([{ moves: [33, 45, 0, 0] }]);
    expect(view.options()).toHaveLength(0);
  });

  test("buscar y elegir con flechas y Enter en el hueco 2 emite el mismo patch", () => {
    const view = mount(pk);
    act(() => click(view.container, view.selector("Movimiento 2")));
    const search = view.container.querySelector("input") as FakeNode;
    act(() => typeInto(search, "grun"));
    expect(view.options()).toHaveLength(1);
    act(() => pressKey(search, "Enter"));
    expect(view.patches).toEqual([{ moves: [33, 45, 0, 0] }]);
    expect(view.options()).toHaveLength(0);
  });

  test("las opciones del hueco son fichas completas y la elegida queda marcada como seleccionada", () => {
    const view = mount(pk);
    act(() => click(view.container, view.selector("Movimiento 1")));
    const placaje = view.options().find((o) => o.text.includes("Placaje")) as FakeNode;
    expect(placaje.getAttribute("aria-selected")).toBe("true");
    expect(placaje.querySelector("span.move-card-full")).not.toBeNull();
    expect(placaje.text).toContain("Físico");
    expect(placaje.text).toContain("35 PP");
  });

  test("los recordables usan el selector compacto y elegir otro emite patch({ relearnMoves }) en esa posición", () => {
    const view = mount(relearnPk);
    const relearn = view.selector("Movimiento recordable 2");
    expect(relearn.querySelector("span.move-card-compact")).not.toBeNull();
    act(() => click(view.container, relearn));
    for (const option of view.options()) {
      expect(option.querySelector("span.move-card-compact")).not.toBeNull();
      expect(option.querySelector("span.move-stats")).toBeNull();
      expect(option.text).not.toContain("PP");
    }
    act(() => click(view.container, view.options().find((o) => o.text.includes("Rapidez")) as FakeNode));
    expect(view.patches).toEqual([{ relearnMoves: [33, 129] }]);
  });

  test("sin especie o sin recordables la sección de recordables no se muestra", () => {
    const noSpecies = { ...relearnPk, summary: { species: 0, level: 20 } } as unknown as PokemonDetail;
    expect(mount(noSpecies).selector("Movimiento recordable 1")).toBeUndefined();
    expect(mount(pk).selector("Movimiento recordable 1")).toBeUndefined();
    expect(mount(relearnPk).selector("Movimiento recordable 1")).toBeDefined();
  });
});
