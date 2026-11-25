import { catalogs } from "./i18n";
import type { MessageKey, Params } from "./i18n";
import type { EvolutionCondition } from "./types";

/** Kinds whose text already says the level: every other kind with a level gets it appended. */
const LEVEL_IN_TEXT = new Set(["level"]);

/** The sentence of how a pre-evolution evolves into a member; a kind without its own text reads as a generic special condition. */
export function conditionText(condition: EvolutionCondition, t: (key: MessageKey, params?: Params) => string): string {
  const key = `pokedex.evolution.${condition.kind}`;
  const known = key in catalogs.es;
  const text = t((known ? key : "pokedex.evolution.special") as MessageKey, { level: condition.level ?? "", detail: condition.detail ?? "" });
  return known && condition.level != null && !LEVEL_IN_TEXT.has(condition.kind) && condition.kind !== "levelUp"
    ? `${text} · ${t("family.evolutionLevel", { level: condition.level })}`
    : text;
}
