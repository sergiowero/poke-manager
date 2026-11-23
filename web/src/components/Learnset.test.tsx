import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { Learnset as LearnsetData } from "../types";
import type { ReactElement, ReactNode } from "react";
import { Learnset, LearnsetView, ReplaceChooser, replaceHandler } from "./Learnset";
import { pendingMove, pressEquip } from "../equip";
import { NO_FILTER, type LearnsetFilter } from "../learnsetFilter";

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

  test("sin enlace de ayuda la fila conserva sus cuatro celdas y el botón Equipar queda en la última", () => {
    const bare: LearnsetData = { levelUp: [{ level: 5, move: 33, name: "Placaje", type: 0, typeName: "", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: null }], machines: [] };
    const row = rowOf(draw("es", bare, [0, 0, 0, 0]), "Placaje");
    const cells = row.replace(/^<li[^>]*>/, "").replace(/<\/li>$/, "");
    // lead, move card, help and button: the missing help link is a placeholder span, so the button never shifts left.
    expect(cells.match(/<span><\/span>/g)?.length).toBe(1);
    expect(cells.endsWith("</button>")).toBe(true);
    expect(cells.indexOf("move-card")).toBeLessThan(cells.indexOf("<button"));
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
    LearnsetView({ learnset, level: 20, moves, ppUps, moveName: (id) => `#${id}`, onEquip: () => {}, t, choosing, onPress, onReplace: () => {}, onCancel: () => {}, filter: NO_FILTER, onFilterChange: () => {} });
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

const mv = (id: number, name: string, type: number, typeName: string, category: 0 | 1 | 2) => ({
  move: id, name, type, typeName, pp: 20, category, power: category === 0 ? 0 : 40, accuracy: 100 as number | null, helpUrl: null,
});

/** Normal and Fuego moves (no Agua), physical, special and status in level-up; the TMs are all Normal and physical. */
const mixed: LearnsetData = {
  levelUp: [
    { level: 1, ...mv(1, "Placaje", 0, "Normal", 1) },
    { level: 5, ...mv(2, "Ascuas", 9, "Fuego", 2) },
    { level: 9, ...mv(3, "Gruñido", 0, "Normal", 0) },
  ],
  machines: [
    { kind: "TM", number: 1, ...mv(4, "Golpe Cuerpo", 0, "Normal", 1) },
    { kind: "TM", number: 2, ...mv(5, "Fuerza", 0, "Normal", 1) },
  ],
};

const drawView = (language: Language, data: LearnsetData, filter: LearnsetFilter) => {
  const i18n = makeI18n(language, async () => {});
  return renderToStaticMarkup(
    <I18nContext.Provider value={i18n}>
      {LearnsetView({ learnset: data, level: 20, moves: [0, 0, 0, 0], ppUps: [0, 0, 0, 0], moveName: (id) => `#${id}`, onEquip: () => {}, t: i18n.t, choosing: null, onPress: () => {}, onReplace: () => {}, onCancel: () => {}, filter, onFilterChange: () => {} })}
    </I18nContext.Provider>,
  );
};

const optionsOf = (html: string) => [...html.matchAll(/<option value="(\d+)">([^<]*)<\/option>/g)].map((m) => m[2]);
const categoryChips = (html: string) => [...html.matchAll(/<button[^>]*class="learn-category-chip"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

describe("filtros de tipo y categoría de la pestaña Movimientos", () => {
  test("ofrece el selector de tipo solo con los tipos del learnset y los chips solo con sus categorías, en español", () => {
    const html = draw("es", mixed, [0, 0, 0, 0]);
    expect(optionsOf(html)).toEqual(["Normal", "Fuego"]);
    expect(categoryChips(html)).toEqual(["Estado", "Físico", "Especial"]);
    expect(html.indexOf("type-filter")).toBeLessThan(html.indexOf("Movimientos por nivel"));
  });

  test("no ofrece categorías ni tipos que no existen y traduce los chips al inglés", () => {
    const noSpecial: LearnsetData = { levelUp: [{ level: 1, ...mv(1, "Placaje", 0, "Normal", 1) }], machines: [{ kind: "TM", number: 1, ...mv(3, "Gruñido", 0, "Normal", 0) }] };
    const html = draw("en", noSpecial, [0, 0, 0, 0]);
    expect(categoryChips(html)).toEqual(["Status", "Physical"]);
    expect(optionsOf(html)).toEqual(["Normal"]);
  });

  test("sin movimientos no muestra los filtros y cada caja muestra el mensaje de lista vacía", () => {
    const html = draw("es", { levelUp: [], machines: [] }, [0, 0, 0, 0]);
    expect(html).not.toContain("type-filter");
    expect(html).not.toContain("learn-category-chip");
    expect(html.match(/No hay movimientos que mostrar/g)?.length).toBe(2);
    expect(html).not.toContain("Ningún movimiento coincide");
  });

  test("la caja de MT sin coincidencias pero con movimientos muestra el mensaje de sin coincidencias y no el de lista vacía", () => {
    const html = drawView("es", mixed, { types: [9], categories: [] });
    const machines = html.slice(html.indexOf("MT y MO"));
    expect(machines).toContain("Ningún movimiento coincide con los filtros");
    expect(machines).not.toContain("No hay movimientos que mostrar");
    expect(machines).not.toContain("<li");
    const levels = html.slice(html.indexOf("Movimientos por nivel"), html.indexOf("MT y MO"));
    expect(levels).toContain("Ascuas");
    expect(levels).not.toContain("Placaje");
  });

  test("el mensaje de sin coincidencias existe en inglés", () => {
    expect(drawView("en", mixed, { types: [9], categories: [] })).toContain("No move matches the filters");
  });

  test("con el filtro vacío ambas cajas muestran todos los movimientos", () => {
    const html = drawView("es", mixed, NO_FILTER);
    expect(html.match(/<li/g)?.length).toBe(5);
    expect(html).not.toContain("Ningún movimiento coincide");
  });
});

describe("los filtros montados de verdad", () => {
  let restore = () => {};
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());

  const mount = (moves = [0, 0, 0, 0]) => {
    const equipped: { moves: number[]; ppUps: number[] }[] = [];
    const container = fakeContainer();
    const root = createRoot(container as never);
    act(() => {
      root.render(
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <Learnset learnset={mixed} level={20} moves={moves} ppUps={[0, 0, 0, 0]} moveName={(id) => `#${id}`} onEquip={(r) => equipped.push(r)} />
        </I18nContext.Provider>,
      );
    });
    const rows = () => container.querySelectorAll("li").map((li) => li.getAttribute("data-move"));
    const chip = (label: string) => container.querySelectorAll("button.learn-category-chip").find((b) => b.text === label) as FakeNode;
    return { container, equipped, rows, chip, press: (b: FakeNode) => act(() => click(container, b)) };
  };

  test("pulsar un chip de categoría filtra ambas cajas, y pulsarlo otra vez las restaura", () => {
    const view = mount();
    expect(view.rows()).toEqual(["1", "2", "3", "4", "5"]);
    view.press(view.chip("Físico"));
    expect(view.chip("Físico").getAttribute("aria-pressed")).toBe("true");
    expect(view.rows()).toEqual(["1", "4", "5"]);
    view.press(view.chip("Estado"));
    expect(view.rows()).toEqual(["1", "3", "4", "5"]);
    view.press(view.chip("Físico"));
    view.press(view.chip("Estado"));
    expect(view.rows()).toEqual(["1", "2", "3", "4", "5"]);
  });

  test("el botón de limpiar categorías aparece solo con una selección y la quita", () => {
    const view = mount();
    expect(view.container.querySelector("button.learn-category-clear")).toBeNull();
    view.press(view.chip("Especial"));
    expect(view.rows()).toEqual(["2"]);
    view.press(view.container.querySelector("button.learn-category-clear") as FakeNode);
    expect(view.rows()).toEqual(["1", "2", "3", "4", "5"]);
    expect(view.container.querySelector("button.learn-category-clear")).toBeNull();
  });

  test("al limpiar las categorías el foco pasa al primer chip en vez de perderse con el botón", () => {
    const view = mount();
    view.press(view.chip("Especial"));
    view.press(view.container.querySelector("button.learn-category-clear") as FakeNode);
    expect(view.chip("Estado").focused).toBe(true);
  });

  test("añadir un tipo desde el selector filtra y se combina con la categoría (Y)", () => {
    const view = mount();
    const select = view.container.querySelector("select") as FakeNode;
    act(() => typeInto(select, "0"));
    view.press(view.container.querySelector("button.type-filter-add") as FakeNode);
    expect(view.rows()).toEqual(["1", "3", "4", "5"]);
    view.press(view.chip("Estado"));
    expect(view.rows()).toEqual(["3"]);
  });

  test("Equipar sigue funcionando en una fila filtrada", () => {
    const view = mount();
    view.press(view.chip("Especial"));
    expect(view.rows()).toEqual(["2"]);
    const button = view.container.querySelector("li")?.querySelector("button") as FakeNode;
    view.press(button);
    expect(view.equipped).toEqual([{ moves: [2, 0, 0, 0], ppUps: [0, 0, 0, 0] }]);
  });

  test("filtrar no cambia los movimientos equipados ni el borrador", () => {
    const view = mount([1, 0, 0, 0]);
    const equippedRow = () => view.container.querySelectorAll("li").find((li) => li.getAttribute("data-move") === "1")?.querySelector("button") as FakeNode;
    expect(equippedRow().getAttribute("disabled")).not.toBeNull();
    view.press(view.chip("Estado"));
    view.press(view.chip("Especial"));
    expect(view.rows()).toEqual(["2", "3"]);
    view.press(view.chip("Estado"));
    view.press(view.chip("Especial"));
    expect(view.rows()).toEqual(["1", "2", "3", "4", "5"]);
    // The equipped move is still marked as equipped, and no filter change emitted a draft.
    expect(equippedRow().getAttribute("disabled")).not.toBeNull();
    expect(view.equipped).toEqual([]);
    // Equipping from a filtered list builds on the untouched draft.
    view.press(view.chip("Especial"));
    view.press(view.container.querySelector("li")?.querySelector("button") as FakeNode);
    expect(view.equipped).toEqual([{ moves: [1, 2, 0, 0], ppUps: [0, 0, 0, 0] }]);
  });
});
