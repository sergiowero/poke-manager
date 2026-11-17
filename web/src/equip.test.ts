import { describe, expect, test } from "bun:test";
import { equipIntent, equipMove, isEquipped, levelMark } from "./equip";

const PLACAJE = 33, GRUNIDO = 45, IMPACTRUENO = 84, RAYO = 85;

describe("equipar un movimiento en el borrador", () => {
  test("va al primer hueco vacío y deja el resto como estaba", () => {
    const result = equipMove([PLACAJE, GRUNIDO, 0, 0], [2, 1, 0, 0], IMPACTRUENO);
    expect(result).toEqual({ moves: [PLACAJE, GRUNIDO, IMPACTRUENO, 0], ppUps: [2, 1, 0, 0] });
  });

  test("con los cuatro ocupados solo cambia el hueco elegido y su Más PP vuelve a 0", () => {
    const result = equipMove([PLACAJE, GRUNIDO, 98, 86], [3, 2, 1, 3], RAYO, 1);
    expect(result).toEqual({ moves: [PLACAJE, RAYO, 98, 86], ppUps: [3, 0, 1, 3] });
  });

  test("con los cuatro ocupados y sin hueco elegido no equipa nada", () => {
    expect(equipMove([PLACAJE, GRUNIDO, 98, 86], [0, 0, 0, 0], RAYO)).toBeNull();
  });

  test("un movimiento ya equipado no se puede equipar de nuevo", () => {
    expect(isEquipped([PLACAJE, GRUNIDO, 0, 0], PLACAJE)).toBe(true);
    expect(isEquipped([PLACAJE, GRUNIDO, 0, 0], RAYO)).toBe(false);
    expect(equipMove([PLACAJE, GRUNIDO, 0, 0], [0, 0, 0, 0], PLACAJE)).toBeNull();
    expect(equipMove([PLACAJE, GRUNIDO, 98, 86], [0, 0, 0, 0], GRUNIDO, 0)).toBeNull();
  });

  test("el hueco vacío no cuenta como movimiento equipado", () => {
    expect(isEquipped([PLACAJE, 0, 0, 0], 0)).toBe(false);
  });

  test("no modifica los arreglos de entrada", () => {
    const moves = [PLACAJE, 0, 0, 0];
    const ppUps = [1, 0, 0, 0];
    equipMove(moves, ppUps, RAYO);
    expect(moves).toEqual([PLACAJE, 0, 0, 0]);
    expect(ppUps).toEqual([1, 0, 0, 0]);
  });
});

describe("marcas del movimiento por nivel", () => {
  test("nivel 1 es inicial, nivel 0 es al evolucionar y uno superior al actual aún no se alcanza", () => {
    expect(levelMark(1, 20)).toBe("start");
    expect(levelMark(0, 20)).toBe("evolve");
    expect(levelMark(30, 20)).toBe("locked");
  });

  test("un nivel ya alcanzado no lleva marca", () => {
    expect(levelMark(10, 20)).toBeNull();
    expect(levelMark(20, 20)).toBeNull();
  });

  test("un movimiento inicial en un Pokémon de nivel 1 sigue siendo inicial", () => {
    expect(levelMark(1, 1)).toBe("start");
  });
});

describe("qué hace pulsar Equipar", () => {
  const ppUps = [1, 2, 3, 0];

  test("con un hueco libre equipa en el primer hueco vacío sin preguntar", () => {
    expect(equipIntent([33, 0, 98, 0], ppUps, 84)).toEqual({ kind: "equip", result: { moves: [33, 84, 98, 0], ppUps: [1, 0, 3, 0] } });
  });

  test("con los cuatro ocupados abre el selector de reemplazo y no equipa todavía", () => {
    expect(equipIntent([33, 45, 98, 85], ppUps, 84)).toEqual({ kind: "choose", move: 84 });
  });

  test("un movimiento ya equipado no equipa ni abre el selector", () => {
    expect(equipIntent([33, 45, 98, 85], ppUps, 45)).toEqual({ kind: "none" });
  });
});
