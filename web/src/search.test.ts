import { describe, expect, test } from "bun:test";
import { filterOptions, matchesTypes } from "./search";

const moves = [
  { id: 33, name: "Tackle (Placaje)" },
  { id: 85, name: "Thunderbolt (Rayo)" },
  { id: 57, name: "Surf" },
  { id: 98, name: "Quick Attack (Ataque Rápido)" },
];

describe("move and item search", () => {
  test("an English name is found while the language is English", () => {
    expect(filterOptions(moves, "tackl", 10).map((m) => m.id)).toEqual([33]);
  });

  test("a Spanish name is found while the language is English, shown as «Tackle (Placaje)»", () => {
    const found = filterOptions(moves, "Placaje", 10);
    expect(found.map((m) => m.name)).toEqual(["Tackle (Placaje)"]);
  });

  test("the secondary name is found ignoring accents and case", () => {
    expect(filterOptions(moves, "rapido", 10).map((m) => m.id)).toEqual([98]);
    expect(filterOptions(moves, "RAYO", 10).map((m) => m.id)).toEqual([85]);
  });

  test("names starting with the query come before names that only contain it", () => {
    const list = [{ id: 1, name: "Fire Fang (Colmillo Ígneo)" }, { id: 2, name: "Wildfire (Fuego Salvaje)" }, { id: 3, name: "Fire Punch (Puño Fuego)" }];
    expect(filterOptions(list, "fire", 10).map((m) => m.id)).toEqual([1, 3, 2]);
  });

  test("a number finds the option with that id and an empty query lists the first options", () => {
    expect(filterOptions(moves, "57", 10).map((m) => m.id)).toEqual([57]);
    expect(filterOptions(moves, "  ", 2).map((m) => m.id)).toEqual([33, 85]);
  });
});

describe("type filter matching", () => {
  const species = [
    { id: 1, name: "Bulbasaur", types: [{ id: 11 }, { id: 3 }] },
    { id: 4, name: "Charmander", types: [{ id: 9 }] },
    { id: 7, name: "Squirtle", types: [{ id: 10 }] },
  ];

  test("matchesTypes keeps Charmander and Squirtle and drops Bulbasaur for Fire and Water", () => {
    expect(species.filter((s) => matchesTypes(s.types, [9, 10])).map((s) => s.name)).toEqual(["Charmander", "Squirtle"]);
  });

  test("a species matches when any of its types is selected, even its second type", () => {
    expect(species.filter((s) => matchesTypes(s.types, [3])).map((s) => s.name)).toEqual(["Bulbasaur"]);
  });

  test("an empty filter excludes nothing, not even something without types", () => {
    expect(species.every((s) => matchesTypes(s.types, []))).toBe(true);
    expect(matchesTypes([], [])).toBe(true);
  });

  test("something without types (an empty slot) never matches a non-empty filter", () => {
    expect(matchesTypes([], [9])).toBe(false);
    expect(matchesTypes(undefined, [9])).toBe(false);
  });
});
