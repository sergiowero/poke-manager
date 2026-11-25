import { normalizeText } from "./search";
import type { ObtainKind, ObtainLocation, PokedexEntry } from "./types";

/** Which numbering orders and labels the list: the game's main regional dex or the national one. */
export type DexMode = "regional" | "national";

/** Which entries the capture filter keeps: every one, the caught ones or the ones not caught yet. */
export type CaptureFilter = "all" | "caught" | "missing";

export interface PokedexFilters {
  query: string;
  /** A species must have every one of these types. */
  types: number[];
  /** A region id; empty means every region. */
  region: string;
  capture: CaptureFilter;
}

/** Entries that match the name (without case or accents), have every chosen type, debuted in the chosen region and pass the capture filter. */
export function filterEntries(entries: PokedexEntry[], filters: PokedexFilters): PokedexEntry[] {
  const query = normalizeText(filters.query.trim());
  return entries.filter((entry) =>
    (!query || normalizeText(entry.name).includes(query)) &&
    filters.types.every((type) => entry.types.some((own) => own.id === type)) &&
    (!filters.region || entry.region === filters.region) &&
    (filters.capture === "all" || entry.caught === (filters.capture === "caught")));
}

/** The server sends the entries in the main regional order; the national mode orders them by species number. */
export function orderEntries(entries: PokedexEntry[], mode: DexMode): PokedexEntry[] {
  return mode === "regional" ? entries : [...entries].sort((a, b) => a.species - b.species);
}

/** The number an entry shows in a mode: its regional number (null when the dex does not include it) or its national one. */
export const entryNumber = (entry: PokedexEntry, mode: DexMode): number | null =>
  mode === "national" ? entry.species : entry.regionalNumber;

export const formatNumber = (number: number | null): string => (number === null ? "—" : `#${String(number).padStart(3, "0")}`);

const KIND_ORDER: ObtainKind[] = ["wild", "gift", "trade", "breeding", "evolution", "versionTrade", "eventOnly", "unavailable"];

/** The distinct kinds of an obtain summary in a stable order. */
export const summaryKinds = (kinds: ObtainKind[]): ObtainKind[] => KIND_ORDER.filter((kind) => kinds.includes(kind));

/** «5» or «3–8»; empty when the levels are unknown. */
export function levelRange(location: ObtainLocation): string {
  const { minLevel, maxLevel } = location;
  if (minLevel === null || maxLevel === null) return "";
  return minLevel === maxLevel ? String(minLevel) : `${minLevel}–${maxLevel}`;
}
