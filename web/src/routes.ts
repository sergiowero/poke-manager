/** The top-level tabs of an open game; each one has exactly one path. */
export type View = "boxes" | "pokedex" | "battle" | "trainer" | "inventory" | "backups";

export const VIEW_IDS: readonly View[] = ["boxes", "pokedex", "battle", "trainer", "inventory", "backups"];

/** What a URL path means: no view is the game list; a species only goes with the Pokédex view. */
export interface Route {
  view: View | null;
  species: number | null;
}

const isView = (segment: string): segment is View => (VIEW_IDS as readonly string[]).includes(segment);

/** Positive national numbers written without leading zeros, so each species has a single canonical path. */
const SPECIES = /^[1-9]\d{0,5}$/;

/** Reads a URL path; whatever is not a known route is the boxes view (the game list only owns "/"). */
export function parseRoute(path: string): Route {
  const segments = path.split("/").slice(1);
  if (segments.at(-1) === "" && segments.length > 1) segments.pop();
  const [first = "", second, ...rest] = segments;
  if (first === "" && second === undefined) return { view: null, species: null };
  if (!isView(first) || rest.length > 0) return { view: "boxes", species: null };
  if (second === undefined) return { view: first, species: null };
  if (first === "pokedex" && SPECIES.test(second)) return { view: "pokedex", species: Number(second) };
  return { view: "boxes", species: null };
}

export function formatRoute(route: Route): string {
  if (route.view === null) return "/";
  return route.view === "pokedex" && route.species !== null ? `/pokedex/${route.species}` : `/${route.view}`;
}

/** The Pokédex entry of a species (never a form) for a game, as a link that can open in another tab. */
export const pokedexEntryUrl = (species: number, gameId: string): string =>
  `${formatRoute({ view: "pokedex", species })}?${new URLSearchParams({ game: gameId }).toString().replace(/\+/g, "%20")}`;

/** The game a URL asks to open (its `game` parameter), if any. */
export function gameFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("game") || null;
}
