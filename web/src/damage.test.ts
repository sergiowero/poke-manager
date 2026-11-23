import { describe, expect, test } from "bun:test";
import { damageText, estimateDamage } from "./damage";
import type { StatRange } from "./types";

// Stats order of the API: HP, Atk, Def, SpA, SpD, Spe.
const attacker = (atk: number, spa = 1) => [100, atk, 1, spa, 1, 1];
const physical = { category: 1 as const, power: 80 };

describe("daño estimado: fórmula oficial", () => {
  test("un movimiento físico de potencia 80 de nivel 50 con Ataque 100 contra Defensa 100 hace 31–37", () => {
    const damage = estimateDamage({ level: 50, stats: attacker(100), move: physical, defense: 100 });
    expect(damage).toEqual({ min: 31, max: 37 });
  });

  test("con STAB y efectividad ×2 cada extremo redondea hacia abajo tras cada multiplicador: 92–110", () => {
    const damage = estimateDamage({ level: 50, stats: attacker(100), move: physical, defense: 100, stab: true, effectiveness: 2 });
    expect(damage).toEqual({ min: 92, max: 110 });
  });

  test("un movimiento especial usa el Ataque Esp. del atacante y la Defensa Esp. del defensor", () => {
    const special = { category: 2 as const, power: 80 };
    const stats = attacker(200, 100);
    const defense: StatRange[] = Array.from({ length: 6 }, () => ({ min: 100, max: 100 }));
    defense[2] = { min: 50, max: 50 };
    expect(estimateDamage({ level: 50, stats, move: special, defense })).toEqual({ min: 31, max: 37 });
    expect(estimateDamage({ level: 50, stats, move: physical, defense })).toEqual(estimateDamage({ level: 50, stats: attacker(200), move: physical, defense: 50 }));
  });

  test("un movimiento físico ignora el Ataque Esp. y la Defensa Esp.", () => {
    const stats = attacker(100, 999);
    const defense: StatRange[] = Array.from({ length: 6 }, (_, i) => ({ min: i === 2 ? 100 : 999, max: i === 2 ? 100 : 999 }));
    expect(estimateDamage({ level: 50, stats, move: physical, defense })).toEqual({ min: 31, max: 37 });
  });

  test("un movimiento de estado no tiene daño estimado", () => {
    expect(estimateDamage({ level: 50, stats: attacker(100), move: { category: 0, power: 0 }, defense: 100 })).toBeNull();
    expect(estimateDamage({ level: 50, stats: attacker(100), move: { category: 0, power: 80 }, defense: 100 })).toBeNull();
  });

  test("un movimiento con potencia 0 no tiene daño estimado", () => {
    expect(estimateDamage({ level: 50, stats: attacker(100), move: { category: 1, power: 0 }, defense: 100 })).toBeNull();
  });

  test("con efectividad ×0 el rango es 0–0", () => {
    expect(estimateDamage({ level: 50, stats: attacker(100), move: physical, defense: 100, effectiveness: 0 })).toEqual({ min: 0, max: 0 });
  });

  test("un movimiento muy débil con efectividad > 0 hace al menos 1 y el mínimo no supera al máximo", () => {
    const damage = estimateDamage({ level: 1, stats: attacker(1), move: { category: 1, power: 10 }, defense: 200, effectiveness: 0.25 })!;
    expect(damage.min).toBeGreaterThanOrEqual(1);
    expect(damage.max).toBeGreaterThanOrEqual(damage.min);
  });

  test("contra un rango de Defensa, el mínimo usa la Defensa máxima y el máximo la mínima", () => {
    const defense: StatRange[] = Array.from({ length: 6 }, (_, i) => (i === 2 ? { min: 50, max: 200 } : { min: 1, max: 1 }));
    const damage = estimateDamage({ level: 50, stats: attacker(100), move: physical, defense })!;
    expect(damage.min).toBe(estimateDamage({ level: 50, stats: attacker(100), move: physical, defense: 200 })!.min);
    expect(damage.max).toBe(estimateDamage({ level: 50, stats: attacker(100), move: physical, defense: 50 })!.max);
  });
});

describe("daño estimado: texto", () => {
  test("un rango se muestra «mín–máx» y la ausencia de daño «—», nunca 0", () => {
    expect(damageText({ min: 31, max: 37 })).toBe("31–37");
    expect(damageText(null)).toBe("—");
  });
});
