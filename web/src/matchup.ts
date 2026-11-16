import type { MatchupTier } from "./types";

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
