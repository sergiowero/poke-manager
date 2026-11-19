/** Lower case without accents, so "électrode" is found by typing "electrode". */
export const normalizeText = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface Searchable {
  id: number;
  name: string;
}

/**
 * Options whose name contains the query; names that start with it (or whose number equals it) come first.
 * Move and item names carry both languages («Tackle (Placaje)»), so typing either one finds them.
 * An empty query returns the first `limit` options.
 */
export function filterOptions<T extends Searchable>(options: T[], query: string, limit: number): T[] {
  const q = normalizeText(query.trim());
  if (!q) return options.slice(0, limit);
  const starts: T[] = [];
  const contains: T[] = [];
  for (const option of options) {
    const name = normalizeText(option.name);
    if (name.startsWith(q) || String(option.id) === q) starts.push(option);
    else if (name.includes(q)) contains.push(option);
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * Whether something with these types passes a type filter: an empty filter lets everything through,
 * otherwise it needs at least one of the selected types (OR). Having no types never matches a non-empty filter.
 */
export function matchesTypes(types: { id: number }[] | undefined, selected: number[]): boolean {
  if (selected.length === 0) return true;
  return (types ?? []).some((type) => selected.includes(type.id));
}
