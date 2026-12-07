import type { MessageKey, Params } from "../i18n";
import { formatEffectiveness } from "../matchup";
import type { TypeMultiplier } from "../types";

type T = (key: MessageKey, params?: Params) => string;

/** The short version of a defensive profile, for a hero card: the types that hit it super effectively (×2, ×4) and those it is immune to (×0). */
export function WeaknessChips({ defenses, t }: { defenses: TypeMultiplier[]; t: T }) {
  const weak = defenses.filter((d) => d.multiplier >= 2).sort((a, b) => b.multiplier - a.multiplier);
  const immune = defenses.filter((d) => d.multiplier === 0);
  if (weak.length === 0 && immune.length === 0) return null;
  return (
    <div className="weakness-chips">
      {weak.length > 0 && (
        <div className="weakness-chips-group">
          <span className="weakness-chips-label">{t("pokedex.weakTo")}</span>
          {weak.map((d) => (
            <span key={d.type} className={`weak-chip type-${d.type}`}>
              {d.name}<b className={d.multiplier >= 4 ? "weak-chip-factor x4" : "weak-chip-factor"}>{formatEffectiveness(d.multiplier)}</b>
            </span>
          ))}
        </div>
      )}
      {immune.length > 0 && (
        <div className="weakness-chips-group">
          <span className="weakness-chips-label">{t("pokedex.immuneTo")}</span>
          {immune.map((d) => (
            <span key={d.type} className={`weak-chip type-${d.type}`}>
              {d.name}<b className="weak-chip-factor x0">{formatEffectiveness(0)}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
