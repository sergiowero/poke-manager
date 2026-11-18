import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Language } from "../i18n";
import { click, fakeContainer, installFakeDom, pressKey, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { MoveOption } from "../types";
import type { MoveCardVariant } from "./MoveCard";
import { MoveSelector } from "./MoveSelector";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const tackle: MoveOption = { id: 33, name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: "https://help/33" };
const growl: MoveOption = { id: 45, name: "Gruñido", type: 0, typeName: "Normal", pp: 40, category: 0, power: 0, accuracy: 100, helpUrl: null };
const swift: MoveOption = { id: 129, name: "Rapidez", type: 0, typeName: "Normal", pp: 20, category: 2, power: 60, accuracy: null, helpUrl: "https://help/129" };
const none: MoveOption = { id: 0, name: "—", type: 0, typeName: "", pp: 0, category: 0, power: 0, accuracy: null, helpUrl: null };
const moves = [none, tackle, growl, swift];

const mount = (value: number, variant?: MoveCardVariant, language: Language = "es") => {
  const picked: number[] = [];
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => {
    root.render(
      <I18nContext.Provider value={makeI18n(language, async () => {})}>
        <MoveSelector moves={moves} value={value} variant={variant} ariaLabel="Movimiento 2" onChange={(id) => picked.push(id)} />
      </I18nContext.Provider>,
    );
  });
  const button = () => container.querySelector("button") as FakeNode;
  return {
    container, picked, button,
    open: () => act(() => click(container, button())),
    search: () => container.querySelector("input") as FakeNode,
    options: () => container.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option"),
  };
};

describe("valor del selector de movimientos", () => {
  test("el valor elegido se dibuja como la ficha completa de su movimiento", () => {
    const view = mount(33);
    expect(view.button().getAttribute("aria-label")).toBe("Movimiento 2");
    expect(view.button().querySelector("span.move-card-full")).not.toBeNull();
    for (const text of ["Placaje", "Normal", "Físico", "40", "100%", "35 PP"]) expect(view.button().text).toContain(text);
  });

  test("el hueco vacío muestra «—» sin tipo, categoría, potencia ni precisión", () => {
    const view = mount(0);
    expect(view.button().text).toContain("—");
    expect(view.button().querySelector("span.type-badge")).toBeNull();
    expect(view.button().querySelector("span.move-stats")).toBeNull();
    expect(view.button().text).not.toContain("PP");
  });

  test("en variante compacta el valor solo trae nombre y tipo", () => {
    const view = mount(33, "compact");
    expect(view.button().querySelector("span.move-card-compact")).not.toBeNull();
    expect(view.button().text).toContain("Placaje");
    expect(view.button().text).toContain("Normal");
    for (const text of ["Físico", "40", "100%", "PP"]) expect(view.button().text).not.toContain(text);
  });
});

describe("opciones del selector de movimientos", () => {
  test("cada opción no vacía es una ficha completa con su enlace de ayuda, y la elegida queda marcada", () => {
    const view = mount(33);
    view.open();
    const options = view.options();
    expect(options).toHaveLength(4);
    const byName = (name: string) => options.find((o) => o.text.includes(name)) as FakeNode;
    for (const name of ["Placaje", "Gruñido", "Rapidez"]) {
      const option = byName(name);
      expect(option.querySelector("span.move-card-full")).not.toBeNull();
      expect(option.text).toContain("Normal");
      expect(option.text).toContain("PP");
    }
    expect(byName("Placaje").text).toContain("Físico");
    expect(byName("Gruñido").text).toContain("Estado");
    expect(byName("Rapidez").text).toContain("Especial");
    expect(byName("Placaje").querySelector("a")?.getAttribute("href")).toBe("https://help/33");
    expect(byName("Placaje").getAttribute("aria-selected")).toBe("true");
    expect(byName("Rapidez").getAttribute("aria-selected")).toBe("false");
  });

  test("la opción vacía muestra solo «—»", () => {
    const view = mount(33);
    view.open();
    const empty = view.options()[0];
    expect(empty.text).toContain("—");
    expect(empty.querySelector("span.type-badge")).toBeNull();
    expect(empty.querySelector("span.move-stats")).toBeNull();
  });

  test("en variante compacta las opciones no traen categoría, potencia, precisión ni PP", () => {
    const view = mount(33, "compact");
    view.open();
    for (const option of view.options()) {
      expect(option.querySelector("span.move-card-compact")).not.toBeNull();
      expect(option.querySelector("span.move-stats")).toBeNull();
      expect(option.text).not.toContain("PP");
    }
  });

  test("en inglés las categorías salen en inglés", () => {
    const view = mount(33, "full", "en");
    view.open();
    expect(view.options().map((o) => o.text).join(" ")).toContain("Physical");
    expect(view.options().map((o) => o.text).join(" ")).not.toContain("Físico");
  });
});

describe("elegir un movimiento", () => {
  test("con clic emite el id de la opción y cierra el desplegable", () => {
    const view = mount(33);
    view.open();
    act(() => click(view.container, view.options()[3]));
    expect(view.picked).toEqual([129]);
    expect(view.options()).toHaveLength(0);
  });

  test("buscando por nombre y con flechas y Enter emite el id y cierra", () => {
    const view = mount(33);
    view.open();
    act(() => typeInto(view.search(), "i"));
    expect(view.options().map((o) => o.text.includes("Gruñido"))).toEqual([true, false]);
    act(() => pressKey(view.search(), "ArrowDown"));
    act(() => pressKey(view.search(), "Enter"));
    expect(view.picked).toEqual([129]);
    expect(view.options()).toHaveLength(0);
  });

  test("Escape cierra sin emitir nada", () => {
    const view = mount(33);
    view.open();
    act(() => pressKey(view.search(), "Escape"));
    expect(view.options()).toHaveLength(0);
    expect(view.picked).toEqual([]);
  });
});
