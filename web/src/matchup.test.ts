import { describe, expect, test } from "bun:test";
import { translate } from "./i18n";
import { clampLevel, dangerPill, groupDefenses, isSameMember, searchSpecies, TIERS } from "./matchup";

const species = [
  { id: 25, name: "Pikachu" },
  { id: 26, name: "Raichu" },
  { id: 101, name: "Électrode" },
  { id: 479, name: "Rotom" },
  { id: 172, name: "Pichu" },
];

describe("species search", () => {
  test("matches by name ignoring case", () => {
    expect(searchSpecies(species, "pika").map((s) => s.id)).toEqual([25]);
    expect(searchSpecies(species, "PIKA").map((s) => s.id)).toEqual([25]);
  });

  test("matches names with an accent when typed without it", () => {
    expect(searchSpecies(species, "electrode").map((s) => s.id)).toEqual([101]);
    expect(searchSpecies(species, "électrode").map((s) => s.id)).toEqual([101]);
  });

  test("names that start with the query come before names that only contain it", () => {
    const list = [{ name: "Sandslash" }, { name: "Slash" }, { name: "Pichu" }];
    expect(searchSpecies(list, "sl").map((s) => s.name)).toEqual(["Slash", "Sandslash"]);
  });

  test("a query with no match returns nothing", () => {
    expect(searchSpecies(species, "zzz")).toEqual([]);
    expect(searchSpecies(species, "   ")).toEqual([]);
  });
});

describe("level", () => {
  test("is clamped to 1-100", () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(150)).toBe(100);
    expect(clampLevel(37.9)).toBe(37);
    expect(clampLevel(Number.NaN)).toBe(50);
  });
});

describe("tiers", () => {
  test("each tier has its own arrow", () => {
    expect(TIERS.favorable.arrow).toBe("▲");
    expect(TIERS.neutral.arrow).toBe("►");
    expect(TIERS.unfavorable.arrow).toBe("▼");
  });
});

describe("evolution family", () => {
  test("only the member matching both species and form is the current target", () => {
    const target = { species: 197, form: 0 };
    expect(isSameMember({ species: 197, form: 0 }, target)).toBe(true);
    expect(isSameMember({ species: 196, form: 0 }, target)).toBe(false);
    expect(isSameMember({ species: 197, form: 1 }, target)).toBe(false);
  });
});

describe("defensive profile", () => {
  const defenses = [
    { type: 10, name: "Agua", multiplier: 2 },
    { type: 5, name: "Roca", multiplier: 4 },
    { type: 9, name: "Fuego", multiplier: 0.5 },
    { type: 11, name: "Planta", multiplier: 0.25 },
    { type: 4, name: "Tierra", multiplier: 0 },
    { type: 12, name: "Eléctrico", multiplier: 2 },
    { type: 1, name: "Lucha", multiplier: 0.5 },
  ];

  test("weaknesses are ordered ×4 before ×2 and resistances ×0.5, ×0.25, then immunities ×0", () => {
    const { weaknesses, strengths } = groupDefenses(defenses);

    expect(weaknesses.map((g) => g.label)).toEqual(["×4", "×2"]);
    expect(strengths.map((g) => g.label)).toEqual(["×0.5", "×0.25", "×0"]);
  });

  test("each group lists its types", () => {
    const { weaknesses, strengths } = groupDefenses(defenses);

    expect(weaknesses[0].types.map((t) => t.name)).toEqual(["Roca"]);
    expect(weaknesses[1].types.map((t) => t.name)).toEqual(["Agua", "Eléctrico"]);
    expect(strengths[0].types.map((t) => t.name)).toEqual(["Fuego", "Lucha"]);
    expect(strengths[2].types.map((t) => t.name)).toEqual(["Tierra"]);
  });

  test("groups with no types come back empty so the view can show an empty state", () => {
    const { weaknesses, strengths } = groupDefenses([{ type: 4, name: "Tierra", multiplier: 0 }]);

    expect(weaknesses.map((g) => g.types.length)).toEqual([0, 0]);
    expect(strengths.map((g) => g.types.length)).toEqual([0, 0, 1]);
  });

  test("neutral multipliers are ignored", () => {
    const { weaknesses, strengths } = groupDefenses([{ type: 0, name: "Normal", multiplier: 1 }]);

    expect([...weaknesses, ...strengths].every((g) => g.types.length === 0)).toBe(true);
  });
});

const es = (key: string, params?: Record<string, string | number>) => translate("es", key, params);
const en = (key: string, params?: Record<string, string | number>) => translate("en", key, params);

describe("danger pill", () => {
  test("is shown from a factor of ×2 up, with the multiplier", () => {
    expect(dangerPill(2, es)?.text).toBe("Recibe ×2");
    expect(dangerPill(4, es)?.text).toBe("Recibe ×4");
  });

  test("is not shown below ×2", () => {
    for (const factor of [1, 0.5, 0.25, 0]) expect(dangerPill(factor, es)).toBeNull();
  });

  test("explains it takes super-effective damage in its accessible label", () => {
    expect(dangerPill(2, es)?.label).toContain("superefectivo");
    expect(dangerPill(2, en)?.text).toBe("Takes ×2");
    expect(dangerPill(2, en)?.label).toContain("super effectively");
  });
});
