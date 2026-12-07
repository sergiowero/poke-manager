import type {
  BackupManifest, BoxDto, BoxInfo, GameDto, Legality, Matchup, Meta, PokemonDetail, PokemonEdit, PokemonSummary,
  Pokedex, PokedexDetail, Pouch, SaveInfo, SlotRef, SpeciesOptions, Status, Trainer, TrainerEdit, WriteResponse,
} from "./types";
import { tr, type Language, type MessageKey, type Params } from "./i18n";

/** An error whose message comes from the server and is meant to be shown to the user. */
export class ApiError extends Error {
  /** `text` is what the server said; a client-owned error carries a catalog key instead and is translated when drawn. */
  constructor(message: string, readonly status: number, readonly key?: MessageKey, readonly params?: Params) {
    super(message);
  }
}

const clientError = (status: number, key: MessageKey, params?: Params) => new ApiError(tr(key, params), status, key, params);

async function request<T>(method: string, url: string, body?: unknown, raw?: BodyInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw clientError(0, "error.connect");
  }
  if (!response.ok) {
    try {
      const data = await response.json();
      if (typeof data?.error === "string") throw new ApiError(data.error, response.status);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      // keep the generic message
    }
    throw clientError(response.status, "error.generic", { status: response.status });
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const slotPath = (id: string, loc: SlotRef) => `/api/saves/${id}/slots/${loc.kind}/${loc.box}/${loc.slot}`;

export const api = {
  status: () => request<Status>("GET", "/api/status"),
  games: () => request<GameDto[]>("GET", "/api/games"),
  setLanguage: (language: Language) => request<{ language: Language }>("PUT", "/api/language", { language }),

  open: (gameId: string, reload = false) =>
    request<{ id: string; info: SaveInfo }>("POST", "/api/saves/open", { gameId, reload }),
  info: (id: string) => request<SaveInfo>("GET", `/api/saves/${id}`),
  meta: (id: string) => request<Meta>("GET", `/api/saves/${id}/meta`),
  write: (id: string, force: boolean) => request<WriteResponse>("POST", `/api/saves/${id}/write`, { force }),
  revert: (id: string) => request<SaveInfo>("POST", `/api/saves/${id}/revert`),

  boxes: (id: string) => request<BoxInfo[]>("GET", `/api/saves/${id}/boxes`),
  box: (id: string, box: number) => request<BoxDto>("GET", `/api/saves/${id}/boxes/${box}`),
  party: (id: string) => request<PokemonSummary[]>("GET", `/api/saves/${id}/party`),

  /** Resolves to null for an empty slot. */
  pokemon: (id: string, loc: SlotRef) =>
    request<PokemonDetail>("GET", slotPath(id, loc)).catch((error) => {
      if (error instanceof ApiError && error.status === 400) return null;
      throw error;
    }),
  update: (id: string, loc: SlotRef, edit: PokemonEdit) => request<PokemonDetail>("PUT", slotPath(id, loc), edit),
  remove: (id: string, loc: SlotRef) => request<void>("DELETE", slotPath(id, loc)),
  legality: (id: string, loc: SlotRef) => request<Legality>("GET", `${slotPath(id, loc)}/legality`),
  exportUrl: (id: string, loc: SlotRef) => `${slotPath(id, loc)}/export`,
  importFile: (id: string, loc: SlotRef, file: Blob) =>
    request<PokemonDetail>("POST", `${slotPath(id, loc)}/import`, undefined, file),
  move: (id: string, from: SlotRef, to: SlotRef) => request<void>("POST", `/api/saves/${id}/slots/move`, { from, to }),
  clone: (id: string, from: SlotRef, to: SlotRef) => request<void>("POST", `/api/saves/${id}/slots/clone`, { from, to }),
  speciesOptions: (id: string, species: number, form: number) =>
    request<SpeciesOptions>("GET", `/api/saves/${id}/species/${species}?form=${form}`),

  matchup: (id: string, species: number, form: number, level: number) =>
    request<Matchup>("GET", `/api/saves/${id}/matchup/${species}?form=${form}&level=${level}`),

  pokedex: (id: string) => request<Pokedex>("GET", `/api/saves/${id}/pokedex`),
  pokedexDetail: (id: string, species: number, form = 0, level = 50) =>
    request<PokedexDetail>("GET", `/api/saves/${id}/pokedex/${species}?form=${form}&level=${level}`),

  trainer: (id: string) => request<Trainer>("GET", `/api/saves/${id}/trainer`),
  updateTrainer: (id: string, edit: TrainerEdit) => request<Trainer>("PUT", `/api/saves/${id}/trainer`, edit),

  inventory: (id: string) => request<Pouch[]>("GET", `/api/saves/${id}/inventory`),
  setPouch: (id: string, type: string, items: { item: number; count: number }[]) =>
    request<Pouch>("PUT", `/api/saves/${id}/inventory/${type}`, items),

  backups: (titleId?: string) =>
    request<BackupManifest[]>("GET", titleId ? `/api/backups?titleId=${titleId}` : "/api/backups"),
  createBackup: (gameId: string, label: string) => request<BackupManifest>("POST", "/api/backups", { gameId, label }),
  restoreBackup: (backupId: string, force: boolean) =>
    request<unknown>("POST", `/api/backups/${backupId}/restore`, { force }),
  deleteBackup: (backupId: string) => request<void>("DELETE", `/api/backups/${backupId}`),
  /** Where a backup downloads as a portable .zip. */
  exportBackupUrl: (backupId: string) => `/api/backups/${encodeURIComponent(backupId)}/export`,
  /** Registers a backup .zip (from another machine) as a new backup of the game. */
  importBackup: (titleId: string, label: string, file: Blob) =>
    request<BackupManifest>(
      "POST", `/api/backups/import?titleId=${encodeURIComponent(titleId)}&label=${encodeURIComponent(label)}`, undefined, file),
};

/** A Pokémon sprite: the Gen 5 pixel sprite, or with `hd` the Pokémon HOME render (the server falls back to Gen 5 when HOME has none). */
export const pokemonSprite = (key: string, options: { hd?: boolean } = {}) =>
  `/api/sprites/${options.hd ? "pokemon-hd" : "pokemon"}/${key}.png`;
export const itemSprite = (key: string) => `/api/sprites/items/${key}.png`;

export const sameSlot = (a: SlotRef | null, b: SlotRef | null) =>
  !!a && !!b && a.kind === b.kind && a.slot === b.slot && (a.kind === "party" || a.box === b.box);

/** The text of an error; a client-owned one is translated now, so it follows the active language. */
export const errorMessage = (error: unknown) =>
  error instanceof ApiError && error.key ? tr(error.key, error.params) : error instanceof Error ? error.message : String(error);
