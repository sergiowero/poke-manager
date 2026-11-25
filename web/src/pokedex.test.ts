import { describe, expect, test } from "bun:test";
import { type CaptureFilter, entryNumber, filterEntries, formatNumber, levelRange, orderEntries, summaryKinds } from "./pokedex";
import type { PokedexEntry } from "./types";

const WATER = { id: 10, name: "Agua" }, FLYING = { id: 2, name: "Volador" }, GRASS = { id: 11, name: "Planta" }, FAIRY = { id: 17, name: "Hada" };
/** Rowlet, Pelipper and Squirtle are caught in the save; the rest are not. */
const CAUGHT = [722, 279, 7];
const entry = (species: number, name: string, regionalNumber: number | null, region: string, ...types: { id: number; name: string }[]): PokedexEntry =>
  ({ species, name, regionalNumber, spriteKey: "unknown", types, region, regionName: region, obtain: ["wild"], caught: CAUGHT.includes(species) });

const entries = [
  entry(722, "Rowlet", 1, "alola", GRASS, FLYING),
  entry(279, "Pelipper", 40, "hoenn", WATER, FLYING),
  entry(669, "Flabébé", 90, "kalos", FAIRY),
  entry(130, "Gyarados", 100, "kanto", WATER, FLYING),
  entry(7, "Squirtle", null, "kanto", WATER),
  entry(1, "Bulbasaur", null, "kanto", GRASS),
];
const none = { query: "", types: [] as number[], region: "", capture: "all" as CaptureFilter };

describe("filters of the Pokédex", () => {
  test("AC-16: the name matches ignoring case and accents", () => {
    expect(filterEntries(entries, { ...none, query: "flabebe" }).map((e) => e.name)).toEqual(["Flabébé"]);
    expect(filterEntries(entries, { ...none, query: "FLABÉBÉ" }).map((e) => e.name)).toEqual(["Flabébé"]);
    expect(filterEntries(entries, { ...none, query: "  rowl " }).map((e) => e.name)).toEqual(["Rowlet"]);
  });

  test("AC-17: several types need the species to have every one of them, and no type filters nothing", () => {
    expect(filterEntries(entries, { ...none, types: [WATER.id, FLYING.id] }).map((e) => e.name)).toEqual(["Pelipper", "Gyarados"]);
    expect(filterEntries(entries, { ...none, types: [WATER.id] }).map((e) => e.name)).toEqual(["Pelipper", "Gyarados", "Squirtle"]);
    expect(filterEntries(entries, none)).toHaveLength(entries.length);
  });

  test("AC-18: the region keeps the species that debuted there, and combines with name and type", () => {
    expect(filterEntries(entries, { ...none, region: "kalos" }).map((e) => e.name)).toEqual(["Flabébé"]);
    expect(filterEntries(entries, { ...none, region: "kanto", types: [WATER.id] }).map((e) => e.name)).toEqual(["Gyarados", "Squirtle"]);
    expect(filterEntries(entries, { ...none, query: "gya", types: [WATER.id], region: "kanto" }).map((e) => e.name)).toEqual(["Gyarados"]);
    expect(filterEntries(entries, { ...none, query: "gya", types: [WATER.id], region: "kalos" })).toEqual([]);
  });

  test("AC-4: Caught keeps only the caught species, Not caught only the others and All keeps everything", () => {
    expect(filterEntries(entries, { ...none, capture: "caught" }).map((e) => e.name)).toEqual(["Rowlet", "Pelipper", "Squirtle"]);
    expect(filterEntries(entries, { ...none, capture: "missing" }).map((e) => e.name)).toEqual(["Flabébé", "Gyarados", "Bulbasaur"]);
    expect(filterEntries(entries, { ...none, capture: "all" })).toHaveLength(entries.length);
  });

  test("AC-5: the capture filter combines with name, types and region", () => {
    expect(filterEntries(entries, { ...none, capture: "caught", types: [WATER.id] }).map((e) => e.name)).toEqual(["Pelipper", "Squirtle"]);
    expect(filterEntries(entries, { ...none, capture: "caught", query: "pel", region: "hoenn" }).map((e) => e.name)).toEqual(["Pelipper"]);
    expect(filterEntries(entries, { ...none, capture: "missing", region: "kanto", types: [WATER.id] }).map((e) => e.name)).toEqual(["Gyarados"]);
  });

  test("AC-8: when no species passes the capture filter and the others the result is empty", () => {
    expect(filterEntries(entries, { ...none, capture: "caught", region: "kalos" })).toEqual([]);
    expect(filterEntries(entries, { ...none, capture: "missing", query: "rowlet" })).toEqual([]);
  });

  test("filtering never changes the order nor the list it receives", () => {
    const before = [...entries];
    filterEntries(entries, { ...none, types: [WATER.id] });
    expect(entries).toEqual(before);
  });
});

describe("dex modes", () => {
  test("the regional mode keeps the server's order and shows the regional number, the national one orders by species", () => {
    expect(orderEntries(entries, "regional").map((e) => e.name)).toEqual(entries.map((e) => e.name));
    expect(orderEntries(entries, "national").map((e) => e.species)).toEqual([1, 7, 130, 279, 669, 722]);
    expect(entryNumber(entries[0], "regional")).toBe(1);
    expect(entryNumber(entries[0], "national")).toBe(722);
    expect(entryNumber(entries[4], "regional")).toBeNull();
    expect(entryNumber(entries[4], "national")).toBe(7);
  });

  test("numbers are padded to three digits and a missing one is a dash", () => {
    expect(formatNumber(7)).toBe("#007");
    expect(formatNumber(722)).toBe("#722");
    expect(formatNumber(1234)).toBe("#1234");
    expect(formatNumber(null)).toBe("—");
  });
});

describe("obtain texts", () => {
  test("the summary keeps one label per kind, in a stable order", () => {
    expect(summaryKinds(["evolution", "wild", "wild", "gift"])).toEqual(["wild", "gift", "evolution"]);
    expect(summaryKinds(["eventOnly"])).toEqual(["eventOnly"]);
  });

  test("a level range is one level, a span, or nothing", () => {
    expect(levelRange({ id: 1, name: "x", minLevel: 5, maxLevel: 5 })).toBe("5");
    expect(levelRange({ id: 1, name: "x", minLevel: 3, maxLevel: 8 })).toBe("3–8");
    expect(levelRange({ id: 1, name: "x", minLevel: null, maxLevel: null })).toBe("");
  });
});
