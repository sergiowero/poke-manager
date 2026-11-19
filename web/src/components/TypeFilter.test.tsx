import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, pressKey, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { NamedOption } from "../types";
import { TypeFilter } from "./TypeFilter";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const types: NamedOption[] = [{ id: 9, name: "Fuego" }, { id: 10, name: "Agua" }, { id: 11, name: "Planta" }];

const mount = (initial: number[] = [], language: Language = "es") => {
  const history: number[][] = [];
  const container = fakeContainer();
  const root = createRoot(container as never);
  const Host = () => {
    const [selected, setSelected] = useState(initial);
    return <TypeFilter types={types} selected={selected} onChange={(next) => { history.push(next); setSelected(next); }} />;
  };
  act(() => {
    root.render(<I18nContext.Provider value={makeI18n(language, async () => {})}><Host /></I18nContext.Provider>);
  });
  return {
    history,
    container,
    select: () => container.querySelector("select") as FakeNode,
    offered: () => container.querySelectorAll("option").map((o) => o.text),
    chips: () => container.querySelectorAll("button").filter((b) => b.matches("button.type-chip")),
    clear: () => container.querySelector("button.type-filter-clear"),
    preview: (id: number) => act(() => typeInto(container.querySelector("select") as FakeNode, String(id))),
    addButton: () => container.querySelector("button.type-filter-add") as FakeNode,
    add(id: number) {
      this.preview(id);
      act(() => click(container, this.addButton()));
    },
    press: (button: FakeNode) => act(() => click(container, button)),
  };
};

describe("TypeFilter", () => {
  test("un tipo ya elegido no se ofrece de nuevo y elegir otro añade un segundo chip", () => {
    const view = mount([9]);
    expect(view.offered()).toEqual(["Añadir tipo", "Agua", "Planta"]);
    expect(view.chips().map((c) => c.text)).toEqual(["Fuego×"]);

    view.add(10);

    expect(view.history).toEqual([[9, 10]]);
    expect(view.chips().map((c) => c.text)).toEqual(["Fuego×", "Agua×"]);
    expect(view.offered()).toEqual(["Añadir tipo", "Planta"]);
  });

  test("recorrer el selector con las flechas solo previsualiza: el tipo entra con Enter o el botón Añadir", () => {
    const view = mount([9]);
    expect(view.addButton().getAttribute("disabled")).not.toBeNull();

    view.preview(10);
    view.preview(11);
    expect(view.history).toEqual([]);
    expect(view.chips().map((c) => c.text)).toEqual(["Fuego×"]);
    expect(view.addButton().getAttribute("disabled")).toBeNull();

    act(() => pressKey(view.select(), "Enter"));
    expect(view.history).toEqual([[9, 11]]);
    expect(view.chips().map((c) => c.text)).toEqual(["Fuego×", "Planta×"]);
    expect(view.addButton().getAttribute("disabled")).not.toBeNull();

    view.preview(10);
    act(() => click(view.container, view.addButton()));
    expect(view.history).toEqual([[9, 11], [9, 11, 10]]);
  });

  test("Enter en el selector sin tipo previsualizado no añade nada", () => {
    const view = mount([9]);
    act(() => pressKey(view.select(), "Enter"));
    expect(view.history).toEqual([]);
  });

  test("sin tipos elegidos no hay chips ni botón de limpiar", () => {
    const view = mount();
    expect(view.chips()).toHaveLength(0);
    expect(view.clear()).toBeNull();
    expect(view.offered()).toHaveLength(4);
  });

  test("quitar un chip saca ese tipo del filtro y lo vuelve a ofrecer", () => {
    const view = mount([9, 10]);
    view.press(view.chips()[0]);
    expect(view.history).toEqual([[10]]);
    expect(view.chips().map((c) => c.text)).toEqual(["Agua×"]);
    expect(view.offered()).toContain("Fuego");
  });

  test("limpiar todo vacía el filtro", () => {
    const view = mount([9, 10]);
    view.press(view.clear() as FakeNode);
    expect(view.history).toEqual([[]]);
    expect(view.chips()).toHaveLength(0);
    expect(view.clear()).toBeNull();
  });

  test("al quitar un chip o limpiar todo el foco pasa al selector en vez de perderse", () => {
    const view = mount([9, 10]);
    expect(view.select().focused).toBe(false);
    view.press(view.chips()[0]);
    expect(view.select().focused).toBe(true);

    view.select().focused = false;
    view.press(view.clear() as FakeNode);
    expect(view.select().focused).toBe(true);
  });

  test("tras añadir un tipo con el botón Añadir el foco pasa al selector y Enter sigue funcionando", () => {
    const view = mount([9]);
    view.preview(10);
    act(() => click(view.container, view.addButton()));
    expect(view.select().focused).toBe(true);

    view.preview(11);
    act(() => pressKey(view.select(), "Enter"));
    expect(view.history).toEqual([[9, 10], [9, 10, 11]]);
  });

  test("si al añadir no queda ningún tipo por ofrecer el foco pasa a un chip en vez de perderse", () => {
    const view = mount([9, 10]);
    view.add(11);
    expect(view.chips().every((c) => !c.focused)).toBe(false);
  });

  test("los textos del filtro salen en el idioma activo; los nombres de tipo vienen ya traducidos del servidor", () => {
    const es = mount([9], "es");
    expect(es.select().getAttribute("aria-label")).toBe("Añadir tipo");
    expect(es.chips()[0].getAttribute("aria-label")).toBe("Quitar tipo Fuego");
    expect(es.clear()?.text).toBe("Limpiar tipos");
    const en = mount([9], "en");
    expect(en.select().getAttribute("aria-label")).toBe("Add type");
    expect(en.chips()[0].getAttribute("aria-label")).toBe("Remove type Fuego");
    expect(en.clear()?.text).toBe("Clear types");
  });
});
