import type { MoveCategory, StatRange } from "./types";

/** Estimated damage in HP: the lowest (random factor 0.85) and highest (random factor 1.00) roll. */
export interface DamageRange {
  min: number;
  max: number;
}

export interface DamageInput {
  level: number;
  /** The attacker's six real stats (HP, Atk, Def, SpA, SpD, Spe). */
  stats: readonly number[];
  move: { category: MoveCategory; power: number };
  /**
   * The defender: one value used as Defense and Sp. Def, or its six stat ranges
   * (the minimum damage uses the highest defense, the maximum damage the lowest).
   */
  defense: number | readonly StatRange[];
  stab?: boolean;
  effectiveness?: number;
}

/** Defense and Sp. Def of the reference defender of the editor, and the one selected at the start. */
export const REFERENCE_DEFENSES = [50, 100, 150, 200];
export const DEFAULT_REFERENCE_DEFENSE = 100;

const ATTACK = 1;
const DEFENSE = 2;
const SPECIAL_ATTACK = 3;
const SPECIAL_DEFENSE = 4;

const MIN_ROLL = 0.85;
const STAB_FACTOR = 1.5;

/** The move deals damage: it is not a status move and has power. */
export const dealsDamage = ({ category, power }: DamageInput["move"]) => category !== 0 && power > 0;

/** Damage of one roll with the official formula, rounding down after every step. `roll` is 0.85 to 1.00. */
function roll(level: number, attack: number, power: number, defense: number, roll: number, stab: boolean, effectiveness: number) {
  const base = Math.floor(Math.floor(Math.floor((2 * level) / 5 + 2) * power * attack / Math.max(defense, 1)) / 50) + 2;
  let damage = Math.floor(base * roll);
  if (stab) damage = Math.floor(damage * STAB_FACTOR);
  damage = Math.floor(damage * effectiveness);
  return effectiveness > 0 ? Math.max(damage, 1) : 0;
}

/** Estimated damage range of a move, or null for status moves and moves without power. */
export function estimateDamage({ level, stats, move, defense, stab = false, effectiveness = 1 }: DamageInput): DamageRange | null {
  if (!dealsDamage(move)) return null;
  const special = move.category === 2;
  const attack = stats[special ? SPECIAL_ATTACK : ATTACK];
  const index = special ? SPECIAL_DEFENSE : DEFENSE;
  const [highestDefense, lowestDefense] =
    typeof defense === "number" ? [defense, defense] : [defense[index].max, defense[index].min];
  return {
    min: roll(level, attack, move.power, highestDefense, MIN_ROLL, stab, effectiveness),
    max: roll(level, attack, move.power, lowestDefense, 1, stab, effectiveness),
  };
}

/** «min–max», or «—» when the move has no estimated damage: never 0. */
export const damageText = (range: DamageRange | null) => (range ? `${range.min}–${range.max}` : "—");
