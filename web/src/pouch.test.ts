import { describe, expect, test } from "bun:test";
import { filterSlots, headerState, pruneSelection, relabelSlots, removeSelected, toggleAll, toggleSelected } from "./pouch";

const slot = (item: number, name: string, count: number) => ({ item, name, spriteKey: "k", count, maxCount: 99, helpUrl: null });

describe("pending pouch edits when the language changes", () => {
  test("keep their items and counts but take the names of the new language", () => {
    const pending = [slot(1, "Potion (Poción)", 7), slot(2, "Antidote (Antídoto)", 3)];
    const legal = [
      { id: 1, name: "Poción (Potion)", spriteKey: "k" },
      { id: 2, name: "Antídoto (Antidote)", spriteKey: "k" },
    ];
    const result = relabelSlots(pending, legal);
    expect(result.map((r) => [r.item, r.name, r.count])).toEqual([[1, "Poción (Potion)", 7], [2, "Antídoto (Antidote)", 3]]);
  });

  test("take the description of the new language too, and drop it when the new language has none", () => {
    const pending = [
      { ...slot(1, "Potion", 7), description: "Restores 20 HP." },
      { ...slot(2, "Antidote", 3), description: "Cures poison." },
    ];
    const legal = [
      { id: 1, name: "Poción", spriteKey: "k", description: "Restaura 20 PS." },
      { id: 2, name: "Antídoto", spriteKey: "k", description: null },
    ];
    const result = relabelSlots(pending, legal);
    expect(result.map((r) => r.description)).toEqual(["Restaura 20 PS.", null]);
  });

  test("an item missing from the legal list keeps its name", () => {
    expect(relabelSlots([slot(9, "Mystery", 1)], [])[0].name).toBe("Mystery");
  });
});

describe("selección de filas de la mochila", () => {
  const pocion = slot(1, "Poción", 5);
  const antidoto = slot(2, "Antídoto", 3);
  const revivir = slot(3, "Revivir", 1);
  const rows = [pocion, antidoto, revivir];

  test("alternar una fila la marca y volver a alternarla la desmarca", () => {
    const marcada = toggleSelected(new Set(), 1);
    expect([...marcada]).toEqual([1]);
    expect([...toggleSelected(marcada, 1)]).toEqual([]);
  });

  test("marcar Poción y Revivir deja ambas en la selección", () => {
    const selection = toggleSelected(toggleSelected(new Set(), 1), 3);
    expect([...selection].sort()).toEqual([1, 3]);
  });

  test("alternar no modifica la selección original", () => {
    const original = new Set([1]);
    toggleSelected(original, 2);
    expect([...original]).toEqual([1]);
  });

  test("marcar la cabecera con ninguna marcada selecciona las tres filas", () => {
    expect([...toggleAll(new Set(), rows)].sort()).toEqual([1, 2, 3]);
  });

  test("marcar la cabecera con alguna marcada selecciona todas", () => {
    expect([...toggleAll(new Set([2]), rows)].sort()).toEqual([1, 2, 3]);
  });

  test("desmarcar la cabecera con todas marcadas vacía la selección", () => {
    expect([...toggleAll(new Set([1, 2, 3]), rows)]).toEqual([]);
  });

  test("la cabecera está marcada con todas, parcial con alguna y vacía con ninguna", () => {
    expect(headerState(new Set([1, 2, 3]), rows)).toBe("all");
    expect(headerState(new Set([2]), rows)).toBe("some");
    expect(headerState(new Set(), rows)).toBe("none");
    expect(headerState(new Set(), [])).toBe("none");
  });

  test("quitar seleccionados deja solo las filas no marcadas con su cantidad y su orden", () => {
    const rest = removeSelected(rows, new Set([1, 3]));
    expect(rest).toEqual([antidoto]);
    expect(removeSelected(rows, new Set([2])).map((r) => r.item)).toEqual([1, 3]);
  });

  test("la selección solo conserva ids presentes en la lista actual", () => {
    expect([...pruneSelection(new Set([1, 9]), rows)]).toEqual([1]);
  });
});

describe("filtrado de las filas de un bolsillo", () => {
  const rows = [slot(1, "Poción (Potion)", 5), slot(2, "Antídoto (Antidote)", 3), slot(3, "Revivir (Revive)", 1)];

  test("AC-1: «poc» deja solo la fila de Poción", () => {
    expect(filterSlots(rows, "poc").map((r) => r.item)).toEqual([1]);
  });

  test("AC-2: «POCION» y «potion» encuentran «Poción (Potion)» sin distinguir mayúsculas ni acentos", () => {
    expect(filterSlots(rows, "POCION").map((r) => r.item)).toEqual([1]);
    expect(filterSlots(rows, "potion").map((r) => r.item)).toEqual([1]);
  });

  test("AC-3: un filtro vacío o solo con espacios devuelve todas las filas en el orden del bolsillo", () => {
    expect(filterSlots(rows, "").map((r) => r.item)).toEqual([1, 2, 3]);
    expect(filterSlots(rows, "   ").map((r) => r.item)).toEqual([1, 2, 3]);
  });

  test("las filas visibles mantienen el orden del bolsillo y un filtro sin coincidencias no deja ninguna", () => {
    expect(filterSlots(rows, "i").map((r) => r.item)).toEqual([1, 2, 3]);
    expect(filterSlots(rows, "zzz")).toEqual([]);
  });
});
