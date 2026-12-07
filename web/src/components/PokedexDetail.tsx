import type { MessageKey, Params } from "../i18n";
import { useT } from "../I18nProvider";
import { formatNumber, levelRange } from "../pokedex";
import { MAX_BAR, statTier } from "../statTier";
import type { ObtainMethod, PokedexDetail as Detail } from "../types";
import { BattleControls, DefenseProfile } from "./BattleDetail";
import { CopyNameButton } from "./CopyNameButton";
import { EvolutionFamily } from "./EvolutionFamily";
import { MoveCard } from "./MoveCard";
import { PokemonSprite, TypeBadge, haloClass } from "./common";
import { StatRadar } from "./StatRadar";
import { WeaknessChips } from "./WeaknessChips";

type T = (key: MessageKey, params?: Params) => string;

/** The text of one way to get a species; the places of a wild, gift or trade encounter are listed by the caller. */
export function methodText(method: ObtainMethod, t: T): string {
  return t(`pokedex.method.${method.kind}` as MessageKey, {
    species: method.fromSpeciesName ?? "",
    version: method.version ?? "",
  });
}

function Method({ method }: { method: ObtainMethod }) {
  const t = useT();
  return (
    <li className={`dex-method dex-method-${method.kind}`}>
      <strong>{methodText(method, t)}</strong>
      {method.locations.length > 0 && (
        <ul className="dex-locations">
          {method.locations.map((location) => {
            const levels = levelRange(location);
            return (
              <li key={location.id}>
                {location.name}
                {levels && <span className="muted small"> · {t("pokedex.level", { level: levels })}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** The page of one species: data, base stats, how to get it and the suggested build. Read-only. */
export function PokedexDetailPage({ detail, statNames, level, onLevelChange, onFormChange, onBack, onOpenSpecies, canOpen }: {
  detail: Detail;
  statNames: string[];
  /** The level chosen for the stat ranges (the detail carries the level of its own response). */
  level: number;
  onLevelChange: (level: number) => void;
  onFormChange: (form: number) => void;
  onBack: () => void;
  /** Opens the page of another species of the evolution family. */
  onOpenSpecies?: (species: number) => void;
  /** Whether a species of the family can be opened (it is in the game's Pokédex); the others stay static. */
  canOpen?: (species: number) => boolean;
}) {
  const t = useT();
  const { recommendation } = detail;
  const stat = (index: number) => statNames[index] ?? String(index);
  const total = detail.baseStats.reduce((sum, value) => sum + value, 0);
  const radarLabel = t("pokedex.radarLabel", {
    stats: detail.baseStats.map((value, index) => `${stat(index)} ${value}`).join(", "),
    total,
  });
  return (
    <div className="dex-detail">
      <button type="button" className="dex-back" onClick={onBack}>{t("pokedex.back")}</button>

      <section className={`battle-box battle-box-wide dex-hero ${haloClass(detail.types)}`.trim()} aria-label={t("pokedex.sectionData")}>
        <PokemonSprite spriteKey={detail.spriteKey} label={detail.name} size={152} hd />
        <div className="dex-hero-main">
          <span className="dex-hero-number">{formatNumber(detail.nationalNumber)}</span>
          <h2>
            {detail.name}
            {detail.formName && <span className="muted"> · {detail.formName}</span>}
            {" "}<CopyNameButton speciesName={detail.name} formName={detail.formName} t={t} />
          </h2>
          <div className="dex-types">{detail.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}</div>
          <dl className="dex-facts">
            <div>
              <dt>{t("pokedex.region")}</dt>
              <dd className="dex-region">{detail.regionName}</dd>
            </div>
            <div>
              <dt>{t("pokedex.national")}</dt>
              <dd className="dex-national">{formatNumber(detail.nationalNumber)}</dd>
            </div>
          </dl>
          <WeaknessChips defenses={detail.defenses} t={t} />
        </div>
        <div className="dex-hero-radar">
          <StatRadar values={detail.baseStats} names={statNames} totalLabel={t("pokedex.total")} label={radarLabel} />
        </div>
        <div className="dex-hero-controls">
          <BattleControls level={level} forms={detail.forms} form={detail.form} onLevelChange={onLevelChange} onFormChange={onFormChange} t={t} />
        </div>
      </section>

      <div className="dex-column">
        <section className="battle-box dex-data" aria-label={t("pokedex.description")}>
          <h3>{t("pokedex.description")}</h3>
          <p className="dex-description">{detail.description ?? t("pokedex.noDescription")}</p>
          <h3>{t("pokedex.numbers")}</h3>
          {detail.numbers.length === 0 ? (
            <p className="muted small">{t("pokedex.noRegionalNumbers")}</p>
          ) : (
            <ul className="dex-numbers">
              {detail.numbers.map((entry) => (
                <li key={entry.dex}><span>{entry.name}</span> <strong>{formatNumber(entry.number)}</strong></li>
              ))}
            </ul>
          )}
        </section>

        <section className="battle-box dex-obtain-section" aria-label={t("pokedex.sectionObtain")}>
          <h3>{t("pokedex.sectionObtain")}</h3>
          <ul className="dex-methods">
            {detail.obtain.map((method, index) => <Method key={`${method.kind}-${index}`} method={method} />)}
          </ul>
        </section>
      </div>

      <div className="dex-column">
        <section className="battle-box dex-stats" aria-label={t("pokedex.stats")}>
          <h3>{t("pokedex.stats")}</h3>
          <div className="battle-stats-scroll"><table className="battle-stats dex-stats-table">
            <thead>
              <tr>
                <th>{t("battle.statsStat")}</th><th>{t("battle.statsBase")}</th><th>{t("battle.statsMin", { level: detail.level })}</th><th>{t("battle.statsMax")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.baseStats.map((value, index) => (
                <tr key={index}>
                  <th scope="row">{stat(index)}</th>
                  <td className="dex-stat-base">
                    <div className="dex-stat-cell">
                      <span className={`dex-stat-value ${statTier(value)}`}>{value}</span>
                      <span className="dex-stat-bar" aria-hidden="true">
                        <span className={`dex-stat-fill ${statTier(value)}`} style={{ width: `${Math.min(100, (value / MAX_BAR) * 100)}%` }} />
                      </span>
                    </div>
                  </td>
                  <td>{detail.statRanges[index]?.min}</td>
                  <td>{detail.statRanges[index]?.max}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">{t("pokedex.total")}</th><td className="dex-stat-base"><span className="dex-stat-value dex-stat-total">{total}</span></td><td colSpan={2} /></tr>
            </tfoot>
          </table></div>
          <p className="muted small">{t("battle.rangeHint")}</p>
        </section>

        <section className="battle-box dex-defenses" aria-label={t("battle.sectionDefenses")}>
          <DefenseProfile defenses={detail.defenses} t={t} />
        </section>
      </div>

      <section className="battle-box battle-box-wide dex-family" aria-label={t("pokedex.sectionEvolution")}>
        <h3>{t("pokedex.sectionEvolution")}</h3>
        <EvolutionFamily family={detail.family} current={{ species: detail.species, form: detail.form }} label={t("pokedex.sectionEvolution")} t={t} showConditions
          onSelect={onOpenSpecies} canSelect={canOpen} />
      </section>

      <section className="battle-box battle-box-wide dex-recommendation" aria-label={t("pokedex.sectionRecommendation")}>
        <h3>{t("pokedex.sectionRecommendation")}</h3>
        <p className="muted small dex-suggestion">{t("pokedex.suggestion")}</p>
        <div className="dex-build">
          <div className="dex-build-item">
            <span className="dex-build-label">{t("pokedex.roleLabel")}</span>
            <p className="dex-role"><strong>{t(`pokedex.role.${recommendation.role}` as MessageKey)}</strong></p>
          </div>
          <div className="dex-build-item">
            <span className="dex-build-label">{t("pokedex.nature")}</span>
            <p className="dex-nature">
              {t("pokedex.natureEffect", {
                name: recommendation.natureName, up: stat(recommendation.upStat), down: stat(recommendation.downStat),
              })}
            </p>
          </div>
          <div className="dex-build-item">
            <span className="dex-build-label">{t("pokedex.evs")}</span>
            <p className="dex-evs visually-hidden">
              {recommendation.evs.map((ev, index) => (ev > 0 ? `${ev} ${stat(index)}` : null)).filter(Boolean).join(" / ")}
            </p>
            <div className="dex-ev-bars" aria-hidden="true">
              {recommendation.evs.map((ev, index) => ev > 0 && (
                <div key={index} className="dex-ev-row">
                  <span className="dex-ev-name">{stat(index)}</span>
                  <span className="dex-ev-bar"><span style={{ width: `${Math.min(100, (ev / 252) * 100)}%` }} /></span>
                  <span className="dex-ev-value">{ev}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <h4>{t("pokedex.moves")}</h4>
        {recommendation.moves.length === 0 ? (
          <p className="muted small">{t("pokedex.noMoves")}</p>
        ) : (
          <ul className="dex-moves">
            {recommendation.moves.map((move) => <li key={move.id}><MoveCard move={move} /></li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
