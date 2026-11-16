import type { MatchupTier, TypeMultiplier } from "./types";

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 100;
export const DEFAULT_LEVEL = 50;
export const MAX_SEARCH_RESULTS = 40;

/** Lower case without accents, so "électrode" is found by typing "electrode". */
export const normalizeText = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const clampLevel = (level: number) =>
  Number.isFinite(level) ? Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.trunc(level))) : DEFAULT_LEVEL;

/** Species whose name matches the query, names that start with it first. An empty query matches nothing. */
export function searchSpecies<T extends { name: string }>(species: T[], query: string, limit = MAX_SEARCH_RESULTS): T[] {
  const q = normalizeText(query.trim());
  if (!q) return [];
  const starts: T[] = [];
  const contains: T[] = [];
  for (const entry of species) {
    const name = normalizeText(entry.name);
    if (name.startsWith(q)) starts.push(entry);
    else if (name.includes(q)) contains.push(entry);
  }
  return [...starts, ...contains].slice(0, limit);
}

export const TIERS: Record<MatchupTier, { arrow: string; label: string }> = {
  favorable: { arrow: "▲", label: "Favorable" },
  neutral: { arrow: "►", label: "Igualado" },
  unfavorable: { arrow: "▼", label: "Desfavorable" },
};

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
export function dangerPill(defenseFactor: number): { text: string; label: string } | null {
  if (defenseFactor < DANGER_THRESHOLD) return null;
  const factor = formatEffectiveness(defenseFactor);
  return {
    text: `Recibe ${factor}`,
    label: `Recibe ${factor} de daño: los tipos del rival le hacen daño superefectivo`,
  };
}
