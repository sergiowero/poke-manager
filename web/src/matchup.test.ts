import { describe, expect, test } from "bun:test";
import { clampLevel, isSameMember, searchSpecies, TIERS } from "./matchup";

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
