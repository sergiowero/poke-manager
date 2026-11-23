import { describe, expect, test } from "bun:test";
import { availableCategories, availableTypes, filterLearnset, NO_FILTER } from "./learnsetFilter";
import type { Learnset, MoveCategory } from "./types";

const move = (id: number, type: number, typeName: string, category: MoveCategory) => ({
  move: id, name: `Mov${id}`, type, typeName, pp: 10, category, power: 40, accuracy: 100 as number | null, helpUrl: null,
});

const NORMAL = 0;
const FIRE = 9;
const WATER = 10;

const learnset: Learnset = {
  levelUp: [
    { level: 1, ...move(1, NORMAL, "Normal", 1) },
    { level: 5, ...move(2, FIRE, "Fuego", 2) },
    { level: 9, ...move(3, FIRE, "Fuego", 1) },
    { level: 12, ...move(4, NORMAL, "Normal", 0) },
  ],
  machines: [
    { kind: "TM", number: 1, ...move(5, FIRE, "Fuego", 2) },
    { kind: "TM", number: 2, ...move(6, NORMAL, "Normal", 1) },
    { kind: "HM", number: 1, ...move(7, FIRE, "Fuego", 0) },
  ],
};

const ids = (list: { move: number }[]) => list.map((m) => m.move);

describe("opciones disponibles del filtro de movimientos", () => {
  test("los tipos disponibles son los del learnset, uno por tipo y con su nombre (el Agua que no existe no aparece)", () => {
    const types = availableTypes(learnset);
    expect(types).toEqual([{ id: NORMAL, name: "Normal" }, { id: FIRE, name: "Fuego" }]);
    expect(types.some((t) => t.id === WATER)).toBe(false);
  });

  test("un tipo que solo está en las MT también se ofrece", () => {
    const only: Learnset = {
      levelUp: [{ level: 1, ...move(1, NORMAL, "Normal", 1) }],
      machines: [{ kind: "TM", number: 3, ...move(8, WATER, "Agua", 2) }],
    };
    expect(availableTypes(only).map((t) => t.id)).toEqual([NORMAL, WATER]);
  });

  test("las categorías disponibles de un learnset con físicos y de estado son Estado y Físico, sin Especial", () => {
    const noSpecial: Learnset = {
      levelUp: [{ level: 1, ...move(1, NORMAL, "Normal", 1) }, { level: 3, ...move(2, NORMAL, "Normal", 0) }],
      machines: [{ kind: "TM", number: 1, ...move(3, FIRE, "Fuego", 1) }],
    };
    expect(availableCategories(noSpecial)).toEqual([0, 1]);
  });

  test("un learnset sin movimientos no ofrece nada", () => {
    expect(availableTypes({ levelUp: [], machines: [] })).toEqual([]);
    expect(availableCategories({ levelUp: [], machines: [] })).toEqual([]);
  });
});

describe("filtrar los movimientos aprendibles", () => {
  test("sin tipos ni categorías seleccionados ambas listas quedan iguales y en el mismo orden", () => {
    const result = filterLearnset(learnset, NO_FILTER);
    expect(ids(result.levelUp)).toEqual([1, 2, 3, 4]);
    expect(ids(result.machines)).toEqual([5, 6, 7]);
  });

  test("con los tipos Fuego y Normal quedan solo los de esos tipos en ambas listas", () => {
    const wide: Learnset = {
      levelUp: [...learnset.levelUp, { level: 20, ...move(10, WATER, "Agua", 2) }],
      machines: [...learnset.machines, { kind: "TM", number: 9, ...move(11, WATER, "Agua", 1) }],
    };
    const result = filterLearnset(wide, { types: [FIRE, NORMAL], categories: [] });
    expect(ids(result.levelUp)).toEqual([1, 2, 3, 4]);
    expect(ids(result.machines)).toEqual([5, 6, 7]);
    const fire = filterLearnset(wide, { types: [FIRE], categories: [] });
    expect(ids(fire.levelUp)).toEqual([2, 3]);
    expect(ids(fire.machines)).toEqual([5, 7]);
  });

  test("con varias categorías la coincidencia es O dentro del eje", () => {
    const result = filterLearnset(learnset, { types: [], categories: [0, 2] });
    expect(ids(result.levelUp)).toEqual([2, 4]);
    expect(ids(result.machines)).toEqual([5, 7]);
  });

  test("con tipo Fuego y categoría Especial quedan solo los que cumplen ambos", () => {
    const result = filterLearnset(learnset, { types: [FIRE], categories: [2] });
    expect(ids(result.levelUp)).toEqual([2]);
    expect(ids(result.machines)).toEqual([5]);
  });

  test("un tipo que no existe en el learnset se ignora y no oculta los movimientos", () => {
    const result = filterLearnset(learnset, { types: [WATER], categories: [] });
    expect(ids(result.levelUp)).toEqual([1, 2, 3, 4]);
    expect(ids(result.machines)).toEqual([5, 6, 7]);
  });

  test("una selección no disponible se ignora aunque haya otra disponible en el mismo eje", () => {
    const result = filterLearnset(learnset, { types: [WATER, FIRE], categories: [] });
    expect(ids(result.levelUp)).toEqual([2, 3]);
  });

  test("una categoría que no existe en el learnset se ignora", () => {
    const noStatus: Learnset = { levelUp: [{ level: 1, ...move(1, NORMAL, "Normal", 1) }], machines: [] };
    expect(ids(filterLearnset(noStatus, { types: [], categories: [0] }).levelUp)).toEqual([1]);
  });

  test("no modifica el learnset de entrada", () => {
    const before = JSON.stringify(learnset);
    filterLearnset(learnset, { types: [FIRE], categories: [2] });
    expect(JSON.stringify(learnset)).toBe(before);
  });
});
