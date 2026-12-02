import { describe, expect, test } from "bun:test";
import { MAX_BAR, statTier } from "./statTier";

describe("nivel de una estadística base", () => {
  test.each([
    [59, "dex-stat-low"],
    [60, "dex-stat-mid"],
    [89, "dex-stat-mid"],
    [90, "dex-stat-high"],
    [119, "dex-stat-high"],
    [120, "dex-stat-top"],
  ])("el valor %d es del nivel %s", (value, tier) => {
    expect(statTier(value)).toBe(tier);
  });

  test("la barra se llena por completo con 180", () => {
    expect(MAX_BAR).toBe(180);
  });
});
