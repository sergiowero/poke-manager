import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { ItemSlot, Pouch } from "../types";
import { api } from "../api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InventoryView, PouchEditor } from "./OtherViews";

const slot = (item: number, name: string, count: number): ItemSlot => ({ item, name, spriteKey: "k", count, maxCount: 99, helpUrl: null });

const pouchWith = (items: ItemSlot[]): Pouch => ({
  type: "items",
  name: "Objetos",
  capacity: 10,
  items,
  legalItems: items.map((i) => ({ id: i.item, name: i.name, spriteKey: "k", maxCount: 99, helpUrl: null })),
});

const three = [slot(1, "Poción", 5), slot(2, "Antídoto", 3), slot(3, "Revivir", 1)];

const draw = (language: Language, pouch: Pouch) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <PouchEditor saveId="s" pouch={pouch} onSaved={async () => {}} />
    </I18nContext.Provider>,
  );

describe("el bolsillo de la Mochila con casillas, montado de verdad", () => {
  let restore = () => {};
  const realSetPouch = api.setPouch;
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());
  afterEach(() => { api.setPouch = realSetPouch; });

  const mount = (pouch: Pouch) => {
    const sent: { type: string; items: { item: number; count: number }[] }[] = [];
    api.setPouch = (async (_id: string, type: string, items: { item: number; count: number }[]) => {
      sent.push({ type, items });
      return pouch;
    }) as typeof api.setPouch;
    const container = fakeContainer();
    const root = createRoot(container as never);
    let current = pouch;
    const show = (next: Pouch) =>
      act(() => {
        current = next;
        root.render(
          <I18nContext.Provider value={makeI18n("es", async () => {})}>
            <PouchEditor key={next.type} saveId="s" pouch={next} onSaved={async () => {}} />
          </I18nContext.Provider>,
        );
      });
    show(pouch);
    const byLabel = (label: string) => container.querySelectorAll("input").find((i) => i.getAttribute("aria-label") === label) as FakeNode;
    const buttonText = (start: string) => container.querySelectorAll("button").find((b) => b.text.startsWith(start)) as FakeNode;
    return {
      container, sent, show, byLabel, buttonText,
      press: (node: FakeNode) => act(() => click(container, node)),
      rowBox: (name: string) => byLabel(`Seleccionar ${name}`),
      headerBox: () => byLabel("Seleccionar todos los objetos"),
      ticked: () => container.querySelectorAll("input").filter((i) => i.getAttribute("aria-label")?.startsWith("Seleccionar ") && i.getAttribute("aria-label") !== "Seleccionar todos los objetos" && (i as FakeNode & { checked?: boolean }).checked).map((i) => i.getAttribute("aria-label")),
      rows: () => container.querySelectorAll("td.item-name").map((cell) => cell.text),
      disabled: (node: FakeNode) => node.getAttribute("disabled") !== null,
      current: () => current,
    };
  };

  test("AC-1: marcar Poción y Revivir deja dos seleccionadas y el botón dice Quitar seleccionados (2) habilitado", () => {
    const view = mount(pouchWith(three));
    view.press(view.rowBox("Poción"));
    view.press(view.rowBox("Revivir"));
    expect(view.ticked()).toEqual(["Seleccionar Poción", "Seleccionar Revivir"]);
    const button = view.buttonText("Quitar seleccionados");
    expect(button.text).toBe("Quitar seleccionados (2)");
    expect(view.disabled(button)).toBe(false);
  });

  test("AC-2: Quitar seleccionados deja solo Antídoto intacto, vacía la selección, habilita Aplicar y Deshacer y no llama a la API", () => {
    const view = mount(pouchWith(three));
    expect(view.disabled(view.buttonText("Aplicar"))).toBe(true);
    view.press(view.rowBox("Poción"));
    view.press(view.rowBox("Revivir"));
    view.press(view.buttonText("Quitar seleccionados"));
    expect(view.rows()).toEqual(["Antídoto"]);
    expect((view.container.querySelectorAll("input").find((i) => i.getAttribute("aria-label") === "Cantidad de Antídoto") as FakeNode & { value: unknown }).value).toBe("3");
    expect(view.ticked()).toEqual([]);
    expect(view.buttonText("Quitar seleccionados").text).toBe("Quitar seleccionados (0)");
    expect(view.disabled(view.buttonText("Aplicar"))).toBe(false);
    expect(view.disabled(view.buttonText("Deshacer"))).toBe(false);
    expect(view.sent).toEqual([]);
  });

  test("AC-3: sin filas marcadas el botón Quitar seleccionados está deshabilitado y muestra 0", () => {
    const view = mount(pouchWith(three));
    const button = view.buttonText("Quitar seleccionados");
    expect(button.text).toBe("Quitar seleccionados (0)");
    expect(view.disabled(button)).toBe(true);
  });

  test("AC-4 y AC-5: la casilla de cabecera selecciona las tres filas y al desmarcarla vacía la selección", () => {
    const view = mount(pouchWith(three));
    view.press(view.headerBox());
    expect(view.ticked()).toHaveLength(3);
    expect((view.headerBox() as FakeNode & { checked: boolean }).checked).toBe(true);
    view.press(view.headerBox());
    expect(view.ticked()).toEqual([]);
    expect((view.headerBox() as FakeNode & { checked: boolean }).checked).toBe(false);
  });

  test("AC-6: con una sola fila marcada la cabecera no está marcada y está en estado parcial", () => {
    const view = mount(pouchWith(three));
    view.press(view.rowBox("Antídoto"));
    const header = view.headerBox() as FakeNode & { checked: boolean; indeterminate: boolean };
    expect(header.checked).toBe(false);
    expect(header.indeterminate).toBe(true);
    view.press(view.headerBox());
    expect((view.headerBox() as FakeNode & { indeterminate: boolean }).indeterminate).toBe(false);
  });

  test("AC-7: Aplicar envía la lista sin las filas quitadas y en su orden, y vacía la edición pendiente y la selección", async () => {
    const view = mount(pouchWith(three));
    view.press(view.rowBox("Antídoto"));
    view.press(view.buttonText("Quitar seleccionados"));
    view.press(view.rowBox("Poción"));
    expect(view.ticked()).toEqual(["Seleccionar Poción"]);
    await act(async () => { click(view.container, view.buttonText("Aplicar")); });
    expect(view.sent).toEqual([{ type: "items", items: [{ item: 1, count: 5 }, { item: 3, count: 1 }] }]);
    expect(view.disabled(view.buttonText("Aplicar"))).toBe(true);
    expect(view.ticked()).toEqual([]);
  });

  test("AC-8: Deshacer devuelve todas las filas originales y vacía la selección", () => {
    const view = mount(pouchWith(three));
    view.press(view.rowBox("Poción"));
    view.press(view.buttonText("Quitar seleccionados"));
    view.press(view.rowBox("Revivir"));
    view.press(view.buttonText("Deshacer"));
    expect(view.rows()).toEqual(["Poción", "Antídoto", "Revivir"]);
    expect(view.ticked()).toEqual([]);
    expect(view.buttonText("Quitar seleccionados").text).toBe("Quitar seleccionados (0)");
  });

  test("AC-9: Quitar individual de una fila marcada la quita y el contador deja de contarla", () => {
    const view = mount(pouchWith(three));
    view.press(view.rowBox("Poción"));
    view.press(view.rowBox("Revivir"));
    expect(view.buttonText("Quitar seleccionados").text).toBe("Quitar seleccionados (2)");
    const pocionRow = view.container.querySelectorAll("tr").find((r) => r.querySelector("td.item-name")?.text === "Poción")!;
    view.press(pocionRow.querySelector("button.link-button") as FakeNode);
    expect(view.rows()).toEqual(["Antídoto", "Revivir"]);
    expect(view.buttonText("Quitar seleccionados").text).toBe("Quitar seleccionados (1)");
  });

  test("AC-10: al cambiar de pestaña en la Mochila y volver ninguna fila queda marcada", async () => {
    const objetos = pouchWith(three);
    const medicinas: Pouch = { ...pouchWith([slot(7, "Hiperpoción", 2)]), type: "medicine", name: "Medicinas" };
    const realInventory = api.inventory;
    api.inventory = (async () => [objetos, medicinas]) as typeof api.inventory;
    try {
      const container = fakeContainer();
      const root = createRoot(container as never);
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await act(async () => {
        root.render(
          <QueryClientProvider client={client}>
            <I18nContext.Provider value={makeI18n("es", async () => {})}>
              <InventoryView saveId="s" onChanged={() => {}} />
            </I18nContext.Provider>
          </QueryClientProvider>,
        );
      });
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      const inputs = () => container.querySelectorAll("input");
      // Labels, not nodes: a failing comparison of cyclic FakeNodes makes bun's differ hang instead of report.
      const ticked = () => inputs()
        .filter((i) => i.getAttribute("aria-label")?.startsWith("Seleccionar ") && i.getAttribute("aria-label") !== "Seleccionar todos los objetos" && (i as FakeNode & { checked?: boolean }).checked)
        .map((i) => i.getAttribute("aria-label"));
      const tab = (name: string) => container.querySelector("nav.tabs")!.querySelectorAll("button").find((b) => b.text.startsWith(name)) as FakeNode;
      const box = inputs().find((i) => i.getAttribute("aria-label") === "Seleccionar Poción") as FakeNode;
      act(() => click(container, box));
      expect(ticked()).toEqual(["Seleccionar Poción"]);
      act(() => click(container, tab("Medicinas")));
      act(() => click(container, tab("Objetos")));
      expect(ticked()).toEqual([]);
    } finally {
      api.inventory = realInventory;
    }
  });

  test("AC-11: un bolsillo vacío muestra el mensaje, no tiene casilla de cabecera y Quitar seleccionados está deshabilitado", () => {
    const view = mount(pouchWith([]));
    expect(view.container.text).toContain("Este bolsillo está vacío.");
    expect(view.headerBox()).toBeUndefined();
    expect(view.disabled(view.buttonText("Quitar seleccionados"))).toBe(true);
  });
});

describe("AC-12: textos de la selección en ambos idiomas", () => {
  test("en español el botón y los aria-label de las casillas están en español", () => {
    const html = draw("es", pouchWith(three));
    expect(html).toContain("Quitar seleccionados");
    expect(html).toContain('aria-label="Seleccionar Poción"');
    expect(html).toContain('aria-label="Seleccionar todos los objetos"');
  });

  test("en inglés el botón y los aria-label de las casillas están en inglés", () => {
    const html = draw("en", pouchWith(three));
    expect(html).toContain("Remove selected");
    expect(html).toContain('aria-label="Select Poción"');
    expect(html).toContain('aria-label="Select all items"');
    expect(html).not.toContain("Quitar seleccionados");
  });
});
