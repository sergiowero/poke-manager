import type { Learnset, MoveCategory, NamedOption } from "./types";

/** The moves the user wants to see: no selection on an axis filters nothing on that axis. */
export interface LearnsetFilter {
  types: number[];
  categories: MoveCategory[];
}

export const NO_FILTER: LearnsetFilter = { types: [], categories: [] };

type Listed = { type: number; typeName: string; category: MoveCategory };

const allMoves = ({ levelUp, machines }: Learnset): Listed[] => [...levelUp, ...machines];

/** Types of the moves in the learnset (level-up and TM/HM), once each, ordered by type id. */
export function availableTypes(learnset: Learnset): NamedOption[] {
  const byId = new Map<number, string>();
  for (const m of allMoves(learnset)) if (!byId.has(m.type)) byId.set(m.type, m.typeName);
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.id - b.id);
}

/** Categories of the moves in the learnset, once each, in the order Status, Physical, Special. */
export function availableCategories(learnset: Learnset): MoveCategory[] {
  const present = new Set(allMoves(learnset).map((m) => m.category));
  return ([0, 1, 2] as const).filter((category) => present.has(category));
}

/** Keeps the moves that match the filter, in their original order; selections the learnset does not offer are ignored. */
export function filterLearnset(learnset: Learnset, filter: LearnsetFilter): Learnset {
  const types = availableTypes(learnset).map((t) => t.id).filter((id) => filter.types.includes(id));
  const categories = availableCategories(learnset).filter((c) => filter.categories.includes(c));
  const keep = (m: Listed) =>
    (types.length === 0 || types.includes(m.type)) && (categories.length === 0 || categories.includes(m.category));
  return { levelUp: learnset.levelUp.filter(keep), machines: learnset.machines.filter(keep) };
}
