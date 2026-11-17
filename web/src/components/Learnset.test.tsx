import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { Learnset as LearnsetData } from "../types";
import type { ReactElement, ReactNode } from "react";
import { Learnset, LearnsetView, ReplaceChooser, replaceHandler } from "./Learnset";
import { pendingMove, pressEquip } from "../equip";

const move = (id: number, name: string) => ({
  move: id, name, type: 13, typeName: "Eléctrico", pp: 30, category: 2 as const, power: 40, accuracy: 100 as number | null, helpUrl: `https://help/${id}`,
});

const learnset: LearnsetData = {
  levelUp: [
    { level: 0, ...move(94, "Psíquico") },
    { level: 1, ...move(84, "Impactrueno") },
    { level: 30, ...move(87, "Trueno") },
  ],
  machines: [
    { kind: "TM", number: 24, ...move(85, "Rayo") },
    { kind: "HM", number: 3, ...move(57, "Surf") },
  ],
};

const draw = (language: Language, data: LearnsetData, moves: number[], level = 20) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <Learnset learnset={data} level={level} moves={moves} ppUps={[0, 0, 0, 0]} moveName={(id) => `#${id}`} onEquip={() => {}} />
    </I18nContext.Provider>,
  );

const rowOf = (html: string, name: string) => {
  const start = html.indexOf(name);
  const open = html.lastIndexOf("<li", start);
  return html.slice(open, html.indexOf("</li>", start));
};

describe("caja de movimientos por nivel", () => {
  test("marca el nivel 1 como inicial, el 0 al evolucionar y el no alcanzado", () => {
    const html = draw("es", learnset, [0, 0, 0, 0]);
    expect(rowOf(html, "Impactrueno")).toContain("Inicial");
    expect(rowOf(html, "Psíquico")).toContain("Al evolucionar");
    expect(rowOf(html, "Trueno")).toContain("Aún no alcanzado");
    expect(rowOf(html, "Impactrueno")).not.toContain("Aún no alcanzado");
  });

  test("cada fila trae su botón Equipar y el enlace de ayuda", () => {
    const html = draw("es", learnset, [0, 0, 0, 0]);
    expect(rowOf(html, "Impactrueno")).toContain("Equipar");
    expect(rowOf(html, "Impactrueno")).toContain("https://help/84");
  });

  test("sin tipo ni enlace de ayuda la fila conserva sus seis celdas y el botón Equipar queda en la última", () => {
    const bare: LearnsetData = { levelUp: [{ level: 5, move: 33, name: "Placaje", type: 0, typeName: "", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: null }], machines: [] };
    const row = rowOf(draw("es", bare, [0, 0, 0, 0]), "Placaje");
    const cells = row.replace(/^<li[^>]*>/, "").replace(/<\/li>$/, "");
    // lead, name, type, pp, help and button: the empty ones are placeholder spans, so the button never shifts left.
    expect(cells.match(/<span><\/span>/g)?.length).toBe(2);
    expect(cells.endsWith("</button>")).toBe(true);
    expect(cells.indexOf("learn-pp")).toBeLessThan(cells.indexOf("<button"));
  });

  test("el botón Equipar está desactivado solo si el movimiento ya está equipado", () => {
    const html = draw("es", learnset, [84, 0, 0, 0]);
    expect(rowOf(html, "Impactrueno")).toMatch(/<button[^>]*disabled/);
    expect(rowOf(html, "Trueno")).not.toMatch(/<button[^>]*disabled/);
  });
});

describe("categoría, potencia y precisión en las filas", () => {
  test("una fila muestra categoría, potencia y precisión junto a tipo y PP, en español", () => {
    const row = rowOf(draw("es", learnset, [0, 0, 0, 0]), "Impactrueno");
    expect(row).toContain("Eléctrico");
    expect(row).toContain(">Especial<");
    expect(row).toContain(">40<");
    expect(row).toContain(">100%<");
    expect(row).toContain("30 PP");
  });

  test("un movimiento de estado sin precisión en inglés muestra Status, potencia — y precisión —", () => {
    const status: LearnsetData = {
      levelUp: [{ level: 7, move: 45, name: "Gruñido", type: 0, typeName: "Normal", pp: 40, category: 0, power: 0, accuracy: null, helpUrl: null }],
      machines: [],
    };
    const row = rowOf(draw("en", status, [0, 0, 0, 0]), "Gruñido");
    expect(row).toContain(">Status<");
    expect(row.match(/>—</g)?.length).toBe(2);
    expect(row).toContain("40 PP");
    expect(row).not.toContain(">0<");
  });

  test("las filas de MT también muestran categoría, potencia y precisión", () => {
    const row = rowOf(draw("es", learnset, [0, 0, 0, 0]), "Rayo");
    expect(row).toContain(">Especial<");
    expect(row).toContain(">100%<");
  });
});

describe("caja de MT y MO", () => {
  test("etiqueta cada máquina con su número y deja las MO después de las MT", () => {
    const html = draw("es", learnset, [0, 0, 0, 0]);
    expect(rowOf(html, "Rayo")).toContain("MT24");
    expect(rowOf(html, "Surf")).toContain("MO03");
    expect(html.indexOf("Rayo")).toBeLessThan(html.indexOf("Surf"));
  });

  test("el botón Equipar de una MT está desactivado si el movimiento ya está equipado", () => {
    const html = draw("es", learnset, [0, 85, 0, 0]);
    expect(rowOf(html, "Rayo")).toMatch(/<button[^>]*disabled/);
    expect(rowOf(html, "Surf")).not.toMatch(/<button[^>]*disabled/);
  });
});

describe("idioma y listas vacías", () => {
  test("los títulos, marcas, botón y etiquetas siguen el idioma activo", () => {
    const es = draw("es", learnset, [0, 0, 0, 0]);
    const en = draw("en", learnset, [0, 0, 0, 0]);
    expect(es).toContain("Movimientos por nivel");
    expect(es).toContain("MT y MO");
    expect(en).toContain("Moves by level");
    expect(en).toContain("TMs and HMs");
    expect(rowOf(en, "Impactrueno")).toContain("Starting move");
    expect(rowOf(en, "Impactrueno")).toContain("Equip");
    expect(rowOf(en, "Rayo")).toContain("TM24");
    expect(rowOf(en, "Surf")).toContain("HM03");
    expect(en).not.toContain("Inicial");
    expect(en).not.toContain("Equipar");
  });

  test("sin datos de aprendizaje muestra el texto de lista vacía en lugar de fallar", () => {
    const empty = { levelUp: [], machines: [] };
    const es = draw("es", empty, [0, 0, 0, 0]);
    const en = draw("en", empty, [0, 0, 0, 0]);
    expect(es).toContain("Movimientos por nivel");
    expect(es).toContain("MT y MO");
    expect(es).toContain("No hay movimientos que mostrar");
    expect(en).toContain("There are no moves to show");
    expect(es).not.toContain("<li");
  });
});

/** Every <button> element of a rendered element tree (ReplaceChooser has no hooks, so it can be called directly). */
const buttonsOf = (node: ReactNode): ReactElement<{ onClick?: () => void }>[] => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(buttonsOf);
  const element = node as ReactElement<{ children?: ReactNode; onClick?: () => void }>;
  const own = element.type === "button" ? [element] : [];
  return [...own, ...buttonsOf(element.props.children)];
};

describe("elegir qué movimiento reemplazar", () => {
  const moves = [33, 45, 98, 85];
  const ppUps = [3, 3, 3, 3];

  test("elegir el hueco 2 cambia solo ese hueco y su Más PP vuelve a 0", () => {
    const equipped: { moves: number[]; ppUps: number[] }[] = [];
    let closed = 0;
    const pick = replaceHandler(moves, ppUps, 84, { onEquip: (r) => equipped.push(r), close: () => closed++ });
    const chooser = ReplaceChooser({
      title: "Reemplazar",
      slotLabels: ["1", "2", "3", "4"],
      cancelLabel: "Cancelar",
      onPick: pick,
      onCancel: () => {},
    });
    const [, slot2] = buttonsOf(chooser);
    slot2.props.onClick?.();
    expect(equipped).toEqual([{ moves: [33, 84, 98, 85], ppUps: [3, 0, 3, 3] }]);
    expect(closed).toBe(1);
  });

  test("cada botón del selector elige su propio hueco y Cancelar no equipa nada", () => {
    const equipped: number[][] = [];
    let cancelled = 0;
    const chooser = ReplaceChooser({
      title: "Reemplazar",
      slotLabels: ["1", "2", "3", "4"],
      cancelLabel: "Cancelar",
      onPick: replaceHandler(moves, ppUps, 84, { onEquip: (r) => equipped.push(r.moves), close: () => {} }),
      onCancel: () => cancelled++,
    });
    const buttons = buttonsOf(chooser);
    expect(buttons).toHaveLength(5);
    buttons.slice(0, 4).forEach((b) => b.props.onClick?.());
    expect(equipped).toEqual([
      [84, 45, 98, 85],
      [33, 84, 98, 85],
      [33, 45, 84, 85],
      [33, 45, 98, 84],
    ]);
    buttons[4].props.onClick?.();
    expect(cancelled).toBe(1);
    expect(equipped).toHaveLength(4);
  });

  test("si un hueco se vació con el selector abierto no escribe en el hueco vacío y cierra el selector", () => {
    const equipped: number[][] = [];
    let closed = 0;
    const emptied = [33, 0, 98, 85];
    replaceHandler(emptied, ppUps, 84, { onEquip: (r) => equipped.push(r.moves), close: () => closed++ })(2);
    expect(equipped).toEqual([]);
    expect(closed).toBe(1);
  });

  test("sin movimiento pendiente no equipa nada y cierra el selector", () => {
    let equipped = 0;
    let closed = 0;
    replaceHandler(moves, ppUps, null, { onEquip: () => equipped++, close: () => closed++ })(1);
    expect(equipped).toBe(0);
    expect(closed).toBe(1);
  });
});

/** Every element of a rendered tree, children included. */
const elementsOf = (node: ReactNode): ReactElement<Record<string, unknown>>[] => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elementsOf);
  const element = node as ReactElement<{ children?: ReactNode }>;
  return [element, ...elementsOf(element.props.children)];
};

describe("equipar con los cuatro huecos ocupados", () => {
  const full = [33, 45, 98, 85];
  const ppUps = [3, 3, 3, 3];
  const t = makeI18n("es", async () => {}).t;
  const view = (moves: number[], choosing: number | null, onPress: (move: number) => void = () => {}) =>
    LearnsetView({ learnset, level: 20, moves, ppUps, moveName: (id) => `#${id}`, onEquip: () => {}, t, choosing, onPress, onReplace: () => {}, onCancel: () => {} });
  const chooserOf = (tree: ReactElement) => elementsOf(tree).filter((e) => e.type === ReplaceChooser);

  test("pulsar Equipar en una fila con los cuatro ocupados pide el movimiento pendiente y no equipa todavía", () => {
    const equipped: number[][] = [];
    const chosen: number[] = [];
    // The Equip button of the Impactrueno row is wired to the view's onPress.
    const pressed: number[] = [];
    const row = elementsOf(view(full, null, (move) => pressed.push(move))).find((e) => e.props.move === 84);
    (row?.props.onEquip as () => void)();
    expect(pressed).toEqual([84]);
    pressEquip(full, ppUps, pressed[0], { onEquip: (r) => equipped.push(r.moves), choose: (move) => chosen.push(move) });
    expect(chosen).toEqual([84]);
    expect(equipped).toEqual([]);
  });

  test("con un hueco libre pulsar Equipar equipa directamente y no abre el selector", () => {
    const equipped: number[][] = [];
    const chosen: number[] = [];
    pressEquip([33, 0, 98, 85], ppUps, 84, { onEquip: (r) => equipped.push(r.moves), choose: (move) => chosen.push(move) });
    expect(equipped).toEqual([[33, 84, 98, 85]]);
    expect(chosen).toEqual([]);
  });

  test("el selector aparece con el movimiento pendiente en el título y un botón por hueco", () => {
    const [chooser] = chooserOf(view(full, 84));
    expect(chooser).toBeDefined();
    expect(chooser.props.title).toContain("#84");
    expect(chooser.props.slotLabels).toHaveLength(4);
    expect(chooserOf(view(full, null))).toHaveLength(0);
  });

  test("el selector abierto se cierra si un hueco se vacía o el movimiento pendiente se equipa por otro lado", () => {
    expect(pendingMove(84, full)).toBe(84);
    expect(pendingMove(84, [33, 0, 98, 85])).toBeNull();
    expect(pendingMove(84, [33, 84, 98, 85])).toBeNull();
    expect(pendingMove(null, full)).toBeNull();
  });
});

describe("el Learnset con estado, montado de verdad", () => {
  let restore = () => {};
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());

  const full = [33, 45, 98, 85];
  const mount = (moves: number[], ppUps = [3, 3, 3, 3]) => {
    const equipped: { moves: number[]; ppUps: number[] }[] = [];
    const container = fakeContainer();
    const root = createRoot(container as never);
    const show = (current: number[]) =>
      act(() => {
        root.render(
          <I18nContext.Provider value={makeI18n("es", async () => {})}>
            <Learnset learnset={learnset} level={20} moves={current} ppUps={ppUps} moveName={(id) => `#${id}`} onEquip={(r) => equipped.push(r)} />
          </I18nContext.Provider>,
        );
      });
    show(moves);
    const rowButton = (move: number) => container.querySelectorAll("li").find((li) => li.getAttribute("data-move") === String(move))?.querySelector("button") as FakeNode;
    return {
      container, equipped, show,
      chooser: () => container.querySelector("div.learn-replace"),
      press: (button: FakeNode) => act(() => click(container, button)),
      rowButton,
    };
  };

  test("pulsar Equipar en una fila con los cuatro ocupados abre el selector con ese movimiento y no equipa todavía", () => {
    const view = mount(full);
    expect(view.chooser()).toBeNull();
    view.press(view.rowButton(84));
    expect(view.chooser()?.text).toContain("#84");
    expect(view.equipped).toEqual([]);
  });

  test("elegir el hueco 2 en el selector abierto equipa ahí, pone su Más PP a 0 y cierra el selector", () => {
    const view = mount(full);
    view.press(view.rowButton(84));
    const slot2 = view.chooser()?.querySelectorAll("button")[1] as FakeNode;
    view.press(slot2);
    expect(view.equipped).toEqual([{ moves: [33, 84, 98, 85], ppUps: [3, 0, 3, 3] }]);
    expect(view.chooser()).toBeNull();
  });

  test("Cancelar cierra el selector sin equipar", () => {
    const view = mount(full);
    view.press(view.rowButton(84));
    const buttons = view.chooser()?.querySelectorAll("button") as FakeNode[];
    view.press(buttons[4]);
    expect(view.chooser()).toBeNull();
    expect(view.equipped).toEqual([]);
  });

  test("con un hueco libre pulsar Equipar equipa directamente y no abre el selector", () => {
    const view = mount([33, 0, 98, 85]);
    view.press(view.rowButton(84));
    expect(view.chooser()).toBeNull();
    expect(view.equipped).toEqual([{ moves: [33, 84, 98, 85], ppUps: [3, 0, 3, 3] }]);
  });

  test("si con el selector abierto un hueco se vacía y se rellena con otro movimiento, el selector no reaparece", () => {
    const view = mount(full);
    view.press(view.rowButton(84));
    expect(view.chooser()).not.toBeNull();
    view.show([33, 0, 98, 85]);
    expect(view.chooser()).toBeNull();
    view.show([33, 99, 98, 85]);
    expect(view.chooser()).toBeNull();
    expect(view.equipped).toEqual([]);
  });
});
