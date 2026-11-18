import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import type { Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import { MoveRow, type MoveRowProps } from "./MoveRow";

const base: MoveRowProps = {
  move: 33, name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: "https://help/33",
  lead: "Nv. 5", equipped: false, onEquip: () => {},
};

const draw = (props: Partial<MoveRowProps>, language: Language = "es") =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <ul><MoveRow {...base} {...props} /></ul>
    </I18nContext.Provider>,
  );

describe("fila estándar de un movimiento aprendible", () => {
  test("trae el lead, la ficha completa, el enlace de ayuda y el botón Equipar", () => {
    const html = draw({});
    expect(html).toContain('data-move="33"');
    expect(html).toContain(">Nv. 5<");
    expect(html).toContain("move-card-full");
    for (const text of ["Placaje", "Normal", ">Físico<", ">40<", ">100%<", ">35 PP<", "Equipar", "https://help/33"]) expect(html).toContain(text);
  });

  test("una fila no alcanzada conserva el estilo bloqueado y su marca; una alcanzada no", () => {
    const locked = draw({ mark: "locked" });
    expect(locked).toContain("learn-row locked");
    expect(locked).toContain("Aún no alcanzado");
    const reached = draw({ mark: "start" });
    expect(reached).not.toContain("locked");
    expect(reached).toContain("Inicial");
    expect(draw({})).not.toContain("learn-mark");
  });

  test("el botón del movimiento equipado está deshabilitado y el del no equipado no", () => {
    expect(draw({ equipped: true })).toMatch(/<button[^>]*disabled/);
    expect(draw({ equipped: true })).toContain("Ya equipado");
    expect(draw({ equipped: false })).not.toMatch(/<button[^>]*disabled/);
  });

  test("pulsar Equipar avisa a quien dibuja la fila, y el botón deshabilitado no", () => {
    const restore = installFakeDom();
    try {
      let pressed = 0;
      const container = fakeContainer();
      const root = createRoot(container as never);
      const show = (equipped: boolean) =>
        act(() => {
          root.render(
            <I18nContext.Provider value={makeI18n("es", async () => {})}>
              <ul><MoveRow {...base} equipped={equipped} onEquip={() => pressed++} /></ul>
            </I18nContext.Provider>,
          );
        });
      show(false);
      act(() => click(container, container.querySelector("button") as FakeNode));
      expect(pressed).toBe(1);
      show(true);
      expect(container.querySelector("button")?.getAttribute("disabled")).not.toBeNull();
    } finally {
      restore();
    }
  });

  test("en inglés la categoría, la marca y el botón salen en inglés", () => {
    const html = draw({ mark: "evolve", lead: "TM24" }, "en");
    expect(html).toContain(">Physical<");
    expect(html).toContain("On evolving");
    expect(html).toContain("Equip");
    expect(html).not.toContain("Físico");
    expect(html).not.toContain("Equipar");
  });
});
