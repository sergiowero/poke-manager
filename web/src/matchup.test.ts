import { describe, expect, test } from "bun:test";
import { translate } from "./i18n";
import type { MatchupEntry } from "./types";
import { advantagePill, clampLevel, combineRankings, dangerPill, groupDefenses, isSameMember, rankTeam, searchSpecies, TIERS } from "./matchup";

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

const entry = (slot: number, tier: MatchupEntry["tier"], score: number, effectiveness: number | null = null) =>
  ({
    slot,
    tier,
    score,
    bestMove: effectiveness === null ? null : { effectiveness },
  }) as unknown as MatchupEntry;

describe("team ranking order", () => {
  test("favorable comes before neutral before unfavorable regardless of score", () => {
    const sorted = rankTeam([entry(0, "unfavorable", 300), entry(1, "favorable", 90), entry(2, "neutral", 150)]);
    expect(sorted.map((e) => e.tier)).toEqual(["favorable", "neutral", "unfavorable"]);
  });

  test("within a tier the higher score goes first, ties by lower slot, without mutating the input", () => {
    const input = [entry(3, "favorable", 90), entry(2, "favorable", 180), entry(1, "favorable", 90)];
    const snapshot = [...input];
    expect(rankTeam(input).map((e) => e.slot)).toEqual([2, 1, 3]);
    expect(input).toEqual(snapshot);
  });
});

describe("advantage pill", () => {
  test("is shown for a best move of ×2 or ×4 with the exact multiplier", () => {
    expect(advantagePill(entry(0, "favorable", 1, 2).bestMove, es)?.text).toBe("Pega ×2");
    expect(advantagePill(entry(0, "favorable", 1, 4).bestMove, es)?.text).toBe("Pega ×4");
    expect(advantagePill(entry(0, "favorable", 1, 2).bestMove, es)?.label).toContain("superefectivo");
  });

  test("is not shown at ×1 or below, nor without a damaging move", () => {
    for (const effectiveness of [1, 0.5, 0.25, 0]) expect(advantagePill(entry(0, "neutral", 1, effectiveness).bestMove, es)).toBeNull();
    expect(advantagePill(null, es)).toBeNull();
  });

  test("speaks English with the same multiplier", () => {
    expect(advantagePill(entry(0, "favorable", 1, 2).bestMove, en)?.text).toBe("Hits ×2");
    expect(advantagePill(entry(0, "favorable", 1, 2).bestMove, en)?.label).toContain("super effectively");
  });
});

describe("species search with a type filter", () => {
  const named = (id: number, name: string, ...types: number[]) => ({ id, name, types: types.map((t) => ({ id: t })) });
  const list = [named(4, "Charmander", 9), named(5, "Charmeleon", 9), named(7, "Squirtle", 10), named(147, "Dratini", 16), named(148, "Dragonair", 16)];

  test("the name query and the types apply together", () => {
    expect(searchSpecies(list, "char", 40, [10])).toEqual([]);
    expect(searchSpecies(list, "char", 40, [9, 10]).map((s) => s.id)).toEqual([4, 5]);
    expect(searchSpecies(list, "s", 40, [9, 10]).map((s) => s.id)).toEqual([7]);
  });

  test("with types and an empty query it lists the matching species, up to the limit", () => {
    expect(searchSpecies(list, "", 40, [16]).map((s) => s.id)).toEqual([147, 148]);
    expect(searchSpecies(list, "  ", 1, [16]).map((s) => s.id)).toEqual([147]);
  });

  test("without types an empty query still lists nothing and the name search is unchanged", () => {
    expect(searchSpecies(list, "", 40, [])).toEqual([]);
    expect(searchSpecies(list, "dra", 40, []).map((s) => s.id)).toEqual([147, 148]);
  });
});

const scored = (slot: number, tier: MatchupEntry["tier"], score: number) => ({ slot, tier, score }) as MatchupEntry;

describe("combined ranking for double battles", () => {
  test("AC-1: favorable against one rival and neutral against the other is favorable and ranks before neutral against both", () => {
    const first = [scored(0, "neutral", 100), scored(1, "favorable", 100)];
    const second = [scored(0, "neutral", 100), scored(1, "neutral", 100)];
    const combined = combineRankings(first, second);
    expect(combined.map((c) => [c.slot, c.tier])).toEqual([[1, "favorable"], [0, "neutral"]]);
  });

  test("AC-2: favorable against one rival and unfavorable against the other is neutral", () => {
    expect(combineRankings([scored(0, "favorable", 1)], [scored(0, "unfavorable", 1)])[0].tier).toBe("neutral");
    expect(combineRankings([scored(0, "unfavorable", 1)], [scored(0, "favorable", 1)])[0].tier).toBe("neutral");
  });

  test("AC-3: neutral against one rival and unfavorable against the other is unfavorable", () => {
    expect(combineRankings([scored(0, "neutral", 1)], [scored(0, "unfavorable", 1)])[0].tier).toBe("unfavorable");
    expect(combineRankings([scored(0, "unfavorable", 1)], [scored(0, "neutral", 1)])[0].tier).toBe("unfavorable");
  });

  test("two rivals on the same side keep that tier", () => {
    expect(combineRankings([scored(0, "favorable", 1)], [scored(0, "favorable", 1)])[0].tier).toBe("favorable");
    expect(combineRankings([scored(0, "unfavorable", 1)], [scored(0, "unfavorable", 1)])[0].tier).toBe("unfavorable");
    expect(combineRankings([scored(0, "neutral", 1)], [scored(0, "neutral", 1)])[0].tier).toBe("neutral");
  });

  test("AC-4: within a tier the higher sum of both scores comes first and a tie goes to the lower slot", () => {
    const first = [scored(0, "neutral", 50), scored(1, "neutral", 80), scored(2, "neutral", 60)];
    const second = [scored(0, "neutral", 50), scored(1, "neutral", 80), scored(2, "neutral", 60)];
    expect(combineRankings(first, second).map((c) => c.slot)).toEqual([1, 2, 0]);
    const tied = combineRankings([scored(3, "neutral", 40), scored(2, "neutral", 30)], [scored(3, "neutral", 40), scored(2, "neutral", 50)]);
    expect(tied.map((c) => [c.slot, c.score])).toEqual([[2, 80], [3, 80]]);
  });

  test("AC-5: one entry per party slot, each carrying the entry against rival 1 and against rival 2", () => {
    const first = [scored(4, "neutral", 1), scored(0, "favorable", 2), scored(2, "unfavorable", 3)];
    const second = [scored(2, "favorable", 4), scored(4, "neutral", 5), scored(0, "neutral", 6)];
    const combined = combineRankings(first, second);
    expect(combined).toHaveLength(3);
    expect(new Set(combined.map((c) => c.slot)).size).toBe(3);
    for (const c of combined) {
      expect(c.first).toBe(first.find((e) => e.slot === c.slot)!);
      expect(c.second).toBe(second.find((e) => e.slot === c.slot)!);
    }
  });

  test("an empty party gives an empty ranking and the inputs are not mutated", () => {
    expect(combineRankings([], [])).toEqual([]);
    const first = [scored(1, "neutral", 1), scored(0, "neutral", 1)];
    combineRankings(first, [scored(1, "neutral", 1), scored(0, "neutral", 1)]);
    expect(first.map((e) => e.slot)).toEqual([1, 0]);
  });
});
