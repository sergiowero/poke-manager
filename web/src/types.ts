// Shapes returned by the Poke Manager API (see src/PokeManager.Core/Saves/Dtos.cs).

export interface Status {
  azaharFound: boolean;
  userDir: string | null;
  sdmcDir: string | null;
  executable: string | null;
  azaharRunning: boolean;
  dataDir: string;
  language: string;
  melonDsFound: boolean;
  melonDsConfigFile: string | null;
  melonDsSaveDirs: string[];
  melonDsRunning: boolean;
}

export interface GameEntry {
  id: string;
  titleId: string;
  savePath: string;
  version: string;
  gameName: string;
  generation: number;
  trainerName: string;
  playTime: string;
  lastModified: string;
  valid: boolean;
  problem: string | null;
  /** "azahar" or "melonds". */
  emulator: string;
}

export interface GameDto {
  game: GameEntry;
  open: boolean;
  dirty: boolean;
  backups: number;
}

export interface SaveInfo {
  version: string;
  gameName: string;
  generation: number;
  trainerName: string;
  playTime: string;
  boxCount: number;
  boxSlotCount: number;
  partyCount: number;
  currentBox: number;
  hasInventory: boolean;
  checksumsValid: boolean;
  dirty: boolean;
  language: string;
  dittobaseGame: string | null;
  savePath: string;
}

export type SlotKind = "box" | "party";

export interface SlotRef {
  kind: SlotKind;
  box: number;
  slot: number;
}

export interface PokemonSummary {
  loc: SlotRef;
  empty: boolean;
  species: number;
  speciesName: string;
  form: number;
  formName: string;
  nickname: string;
  isNicknamed: boolean;
  level: number;
  isShiny: boolean;
  isEgg: boolean;
  gender: number;
  heldItem: number;
  heldItemName: string;
  spriteKey: string;
  itemSpriteKey: string | null;
  legal: boolean;
  locked: boolean;
  types: NamedOption[];
}

export interface BoxInfo {
  index: number;
  name: string;
  count: number;
}

export interface BoxDto {
  index: number;
  name: string;
  slots: PokemonSummary[];
}

export interface NamedOption {
  id: number;
  name: string;
}

/** Damage class of a move: 0 status (effect), 1 physical, 2 special. */
export type MoveCategory = 0 | 1 | 2;

/** What every move shows besides its type and PP. `accuracy` is null for moves that never miss or have none. */
export interface MoveStats {
  category: MoveCategory;
  power: number;
  accuracy: number | null;
}

export interface MoveSlot extends MoveStats {
  move: number;
  name: string;
  type: number;
  typeName: string;
  pp: number;
  ppUps: number;
  maxPp: number;
  helpUrl: string | null;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export interface LevelUpMove extends Omit<MoveSlot, "ppUps" | "maxPp"> {
  /** 1 is the starting moveset; 0 is learned when evolving. */
  level: number;
}

export interface MachineMove extends Omit<MoveSlot, "ppUps" | "maxPp"> {
  kind: "TM" | "HM";
  number: number;
}

export interface Learnset {
  levelUp: LevelUpMove[];
  machines: MachineMove[];
}

export interface FormOption {
  form: number;
  name: string;
  spriteKey: string;
}

export interface AbilityOption {
  index: number;
  ability: number;
  name: string;
  hidden: boolean;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export interface SpeciesOptions {
  species: number;
  form: number;
  forms: FormOption[];
  abilities: AbilityOption[];
  genders: number[];
  baseStats: number[];
  types: NamedOption[];
  helpUrl: string;
}

export interface Legality {
  valid: boolean;
  report: string;
  encounter: string;
}

export interface PokemonDetail {
  summary: PokemonSummary;
  exp: number;
  nature: number;
  natureName: string;
  ability: number;
  abilityName: string;
  abilityIndex: number;
  ivs: number[];
  evs: number[];
  stats: number[];
  baseStats: number[];
  types: NamedOption[];
  moves: MoveSlot[];
  relearnMoves: MoveSlot[];
  otName: string;
  otGender: number;
  tid: number;
  sid: number;
  ball: number;
  ballName: string;
  metLocation: number;
  metLocationName: string;
  metLevel: number;
  metDate: string | null;
  eggLocation: number;
  friendship: number;
  language: number;
  version: number;
  versionName: string;
  pid: string;
  encryptionConstant: string;
  fateful: boolean;
  options: SpeciesOptions;
  legality: Legality;
  helpUrl: string;
  abilityHelpUrl: string | null;
  itemHelpUrl: string | null;
  /** Game text of the ability and of the held item; null when there is none (no held item). */
  abilityDescription?: string | null;
  itemDescription?: string | null;
  learnset: Learnset;
  family: EvolutionStage[];
}

export interface PokemonEdit {
  species?: number;
  form?: number;
  nickname?: string;
  level?: number;
  nature?: number;
  abilityIndex?: number;
  heldItem?: number;
  gender?: number;
  isShiny?: boolean;
  isEgg?: boolean;
  ivs?: number[];
  evs?: number[];
  moves?: number[];
  ppUps?: number[];
  relearnMoves?: number[];
  otName?: string;
  otGender?: number;
  tid?: number;
  sid?: number;
  ball?: number;
  metLocation?: number;
  metLevel?: number;
  metDate?: string;
  eggLocation?: number;
  friendship?: number;
  language?: number;
  version?: number;
  fateful?: boolean;
}

export interface SpeciesOption {
  id: number;
  name: string;
  spriteKey: string;
  helpUrl: string;
  types: NamedOption[];
}

export interface MoveOption extends MoveStats {
  id: number;
  name: string;
  type: number;
  typeName: string;
  pp: number;
  helpUrl: string | null;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export interface ItemOption {
  id: number;
  name: string;
  spriteKey: string;
  maxCount: number;
  helpUrl: string | null;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export interface NatureOption {
  id: number;
  name: string;
  up: number;
  down: number;
}

export interface BallOption {
  id: number;
  name: string;
  spriteKey: string;
}

export interface Meta {
  species: SpeciesOption[];
  moves: MoveOption[];
  heldItems: ItemOption[];
  abilities: NamedOption[];
  natures: NatureOption[];
  balls: BallOption[];
  types: NamedOption[];
  locations: NamedOption[];
  eggLocations: NamedOption[];
  languages: NamedOption[];
  versions: NamedOption[];
  statNames: string[];
  maxIv: number;
  maxEv: number;
  maxEvTotal: number;
  maxNicknameLength: number;
  maxTrainerNameLength: number;
}

export interface Trainer {
  name: string;
  gender: number;
  tid: number;
  sid: number;
  tidDigits: number;
  sidDigits: number;
  money: number;
  maxMoney: number;
  playedHours: number;
  playedMinutes: number;
  playedSeconds: number;
  language: number;
  languageName: string;
  maxNameLength: number;
}

export type TrainerEdit = Partial<Pick<Trainer, "name" | "gender" | "tid" | "sid" | "money" | "playedHours" | "playedMinutes" | "playedSeconds">>;

export interface ItemSlot {
  item: number;
  name: string;
  spriteKey: string;
  count: number;
  maxCount: number;
  helpUrl: string | null;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export interface Pouch {
  type: string;
  name: string;
  capacity: number;
  items: ItemSlot[];
  legalItems: ItemOption[];
}

/** Why a backup exists; only the three "before-*" ones are automatic (and prunable). */
export type BackupReason = "manual" | "before-write" | "before-restore" | "before-trade" | "imported";

export interface BackupManifest {
  id: string;
  titleId: string;
  gameName: string;
  version: string;
  trainerName: string;
  playTime: string;
  createdUtc: string;
  reason: BackupReason;
  label: string | null;
}

export interface WriteResponse {
  info: SaveInfo;
  backup: BackupManifest | null;
}

// ----- Battle sandbox -------------------------------------------------------------------------

export interface StatRange {
  min: number;
  max: number;
}

/** What its pre-evolution needs to evolve into a member; `kind` picks the text and `detail` is a game name (item, move, type, species, version) in the active language. */
export interface EvolutionCondition {
  kind: string;
  level: number | null;
  detail: string | null;
}

export interface EvolutionMember {
  species: number;
  speciesName: string;
  form: number;
  formName: string;
  spriteKey: string;
  /** Level at which its pre-evolution evolves into it by leveling up; null when it does not depend on a level or for the root. */
  evolutionLevel: number | null;
  /** Every way its pre-evolution evolves into it; empty for the root of the family. */
  conditions: EvolutionCondition[];
}

export interface EvolutionStage {
  stage: number;
  members: EvolutionMember[];
}

/** How much damage an attacking type deals to the target; neutral (×1) types are not listed. */
export interface TypeMultiplier {
  type: number;
  name: string;
  multiplier: number;
}

export interface MatchupTarget {
  species: number;
  speciesName: string;
  form: number;
  formName: string;
  spriteKey: string;
  level: number;
  types: NamedOption[];
  baseStats: number[];
  statRanges: StatRange[];
  forms: FormOption[];
  family: EvolutionStage[];
  defenses: TypeMultiplier[];
}

export interface MatchupMove extends MoveStats {
  move: number;
  name: string;
  type: number;
  typeName: string;
  stab: boolean;
  effectiveness: number;
  score: number;
  /** Game text explaining it; null when there is none. */
  description?: string | null;
}

export type MatchupTier = "favorable" | "neutral" | "unfavorable";

export interface MatchupEntry {
  slot: number;
  species: number;
  speciesName: string;
  form: number;
  /** Localized name of the form; empty for the default form. */
  formName: string;
  nickname: string;
  spriteKey: string;
  level: number;
  /** Real stats of the member: HP, Atk, Def, SpA, SpD, Spe. */
  stats: number[];
  types: NamedOption[];
  bestMove: MatchupMove | null;
  offenseScore: number;
  defenseFactor: number;
  score: number;
  tier: MatchupTier;
}

export interface Matchup {
  target: MatchupTarget;
  ranking: MatchupEntry[];
}

// ----- Pokédex (read-only) ---------------------------------------------------------------------

/** A region of origin for the filter: kanto, johto, hoenn, sinnoh, unova, kalos or alola. */
export interface RegionOption {
  id: string;
  name: string;
}

/** A Pokédex of the game: a regional one or "national". `main` marks the game's main regional dex. */
export interface DexInfo {
  id: string;
  name: string;
  main: boolean;
  count: number;
}

/** How a species is obtained; `eventOnly` and `unavailable` are never mixed with another kind. */
export type ObtainKind = "wild" | "gift" | "trade" | "breeding" | "evolution" | "versionTrade" | "eventOnly" | "unavailable";

export interface PokedexEntry {
  species: number;
  /** Number in the main regional dex; null when that dex does not include the species. */
  regionalNumber: number | null;
  name: string;
  spriteKey: string;
  types: NamedOption[];
  region: string;
  regionName: string;
  obtain: ObtainKind[];
  /** The save's Pokédex has the species as caught (even if the Pokémon was released). */
  caught: boolean;
}

export interface Pokedex {
  mainDex: string;
  dexes: DexInfo[];
  regions: RegionOption[];
  entries: PokedexEntry[];
  /** How many of the entries are caught. */
  caughtCount: number;
}

export interface ObtainLocation {
  id: number;
  name: string;
  minLevel: number | null;
  maxLevel: number | null;
}

export interface ObtainMethod {
  kind: ObtainKind;
  locations: ObtainLocation[];
  fromSpecies: number | null;
  fromSpeciesName: string | null;
  /** The counterpart game of a version trade, e.g. «Y». */
  version: string | null;
}

export interface DexNumber {
  dex: string;
  name: string;
  number: number;
}

export interface Recommendation {
  role: "physical" | "special";
  nature: number;
  natureName: string;
  /** Stat indexes in the order HP, Atk, Def, SpA, SpD, Spe. */
  upStat: number;
  downStat: number;
  evs: number[];
  moves: MoveOption[];
}

export interface PokedexDetail {
  species: number;
  name: string;
  spriteKey: string;
  types: NamedOption[];
  description: string | null;
  region: string;
  regionName: string;
  nationalNumber: number;
  numbers: DexNumber[];
  baseStats: number[];
  forms: FormOption[];
  obtain: ObtainMethod[];
  recommendation: Recommendation;
  helpUrl: string;
  family: EvolutionStage[];
  /** The form shown (0 = base) and its name ("" for the base form). */
  form: number;
  formName: string;
  /** The level the stat ranges were calculated at (1-100). */
  level: number;
  /** Minimum and maximum of each stat at `level`. */
  statRanges: StatRange[];
  /** The non-neutral damage multipliers of each attacking type against the types of the form shown. */
  defenses: TypeMultiplier[];
}
