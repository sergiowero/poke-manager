import type { MatchupEntry, MatchupMove, MatchupTier, TypeMultiplier } from "./types";
import type { MessageKey, Params } from "./i18n";
import { matchesTypes, normalizeText } from "./search";

export { normalizeText };

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 100;
export const DEFAULT_LEVEL = 50;
export const MAX_SEARCH_RESULTS = 40;

export const clampLevel = (level: number) =>
  Number.isFinite(level) ? Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.trunc(level))) : DEFAULT_LEVEL;

/**
 * Species whose name matches the query and that have at least one of the selected types, names that start with the query first.
 * An empty query matches nothing, unless types are selected: then it lists the species of those types.
 */
export function searchSpecies<T extends { name: string; types?: { id: number }[] }>(
  species: T[], query: string, limit = MAX_SEARCH_RESULTS, selectedTypes: number[] = [],
): T[] {
  const q = normalizeText(query.trim());
  if (!q && selectedTypes.length === 0) return [];
  const starts: T[] = [];
  const contains: T[] = [];
  for (const entry of species) {
    if (!matchesTypes(entry.types, selectedTypes)) continue;
    const name = normalizeText(entry.name);
    if (!q || name.startsWith(q)) starts.push(entry);
    else if (name.includes(q)) contains.push(entry);
  }
  return [...starts, ...contains].slice(0, limit);
}

/** `labelKey` is a key of the text catalog. */
export const TIERS: Record<MatchupTier, { arrow: string; labelKey: "tier.favorable" | "tier.neutral" | "tier.unfavorable" }> = {
  favorable: { arrow: "▲", labelKey: "tier.favorable" },
  neutral: { arrow: "►", labelKey: "tier.neutral" },
  unfavorable: { arrow: "▼", labelKey: "tier.unfavorable" },
};

const TIER_ORDER: Record<MatchupTier, number> = { favorable: 0, neutral: 1, unfavorable: 2 };

/** Team ordered best to worst: tier first, then higher score, then lower slot. Returns a new array. */
export const rankTeam = (ranking: MatchupEntry[]): MatchupEntry[] =>
  [...ranking].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || b.score - a.score || a.slot - b.slot);

/** A party member evaluated against both rivals of a double battle. */
export interface CombinedEntry {
  slot: number;
  /** Tier against both rivals together. */
  tier: MatchupTier;
  /** Sum of the scores against each rival. */
  score: number;
  first: MatchupEntry;
  second: MatchupEntry;
}

const TIER_VALUE: Record<MatchupTier, number> = { favorable: 1, neutral: 0, unfavorable: -1 };

/** Favorable + neutral stays favorable, favorable + unfavorable cancels out to neutral, neutral + unfavorable is unfavorable. */
const combineTiers = (a: MatchupTier, b: MatchupTier): MatchupTier => {
  const sum = TIER_VALUE[a] + TIER_VALUE[b];
  return sum > 0 ? "favorable" : sum < 0 ? "unfavorable" : "neutral";
};

/**
 * The party against both rivals, one entry per slot present in both matchups, ordered best to worst:
 * combined tier first, then higher summed score, then lower slot. Returns a new array.
 */
export function combineRankings(first: MatchupEntry[], second: MatchupEntry[]): CombinedEntry[] {
  const bySlot = new Map(second.map((entry) => [entry.slot, entry]));
  const combined: CombinedEntry[] = [];
  for (const a of first) {
    const b = bySlot.get(a.slot);
    if (b) combined.push({ slot: a.slot, tier: combineTiers(a.tier, b.tier), score: a.score + b.score, first: a, second: b });
  }
  return combined.sort((x, y) => TIER_ORDER[x.tier] - TIER_ORDER[y.tier] || y.score - x.score || x.slot - y.slot);
}

/** "×2", "×0.5", "×0" */
export const formatEffectiveness = (value: number) => `×${value}`;

/** Whether a family member is the species/form currently being looked up. */
export const isSameMember = (member: { species: number; form: number }, target: { species: number; form: number }) =>
  member.species === target.species && member.form === target.form;

export interface DefenseGroup {
  multiplier: number;
  label: string;
  types: TypeMultiplier[];
}

/** Multipliers shown as weaknesses and as strengths (resistances and immunities), in display order. */
export const WEAKNESS_MULTIPLIERS = [4, 2];
export const STRENGTH_MULTIPLIERS = [0.5, 0.25, 0];

/** Minimum best-move effectiveness at which a party member is flagged as hitting super effectively. */
export const ADVANTAGE_THRESHOLD = 2;

/** Minimum defensive factor at which a party member is flagged as taking extra damage. */
export const DANGER_THRESHOLD = 2;

const groupBy = (defenses: TypeMultiplier[], multipliers: number[]): DefenseGroup[] =>
  multipliers.map((multiplier) => ({
    multiplier,
    label: formatEffectiveness(multiplier),
    types: defenses.filter((d) => d.multiplier === multiplier),
  }));

/** Splits the target's defensive profile into weaknesses (×4, ×2) and strengths (×0.5, ×0.25, ×0), keeping empty groups. */
export const groupDefenses = (defenses: TypeMultiplier[]) => ({
  weaknesses: groupBy(defenses, WEAKNESS_MULTIPLIERS),
  strengths: groupBy(defenses, STRENGTH_MULTIPLIERS),
});

/** The danger pill of a party member, or null when the target's types cannot hit it super effectively. */
export function dangerPill(
  defenseFactor: number,
  t: (key: MessageKey, params?: Params) => string,
): { text: string; label: string } | null {
  if (defenseFactor < DANGER_THRESHOLD) return null;
  const factor = formatEffectiveness(defenseFactor);
  return {
    text: t("battle.dangerText", { factor }),
    label: t("battle.dangerLabel", { factor }),
  };
}

/** The advantage pill of a party member, or null when its best move does not hit super effectively. */
export function advantagePill(
  bestMove: Pick<MatchupMove, "effectiveness"> | null,
  t: (key: MessageKey, params?: Params) => string,
): { text: string; label: string } | null {
  if (!bestMove || bestMove.effectiveness < ADVANTAGE_THRESHOLD) return null;
  const factor = formatEffectiveness(bestMove.effectiveness);
  return {
    text: t("battle.advantageText", { factor }),
    label: t("battle.advantageLabel", { factor }),
  };
}
