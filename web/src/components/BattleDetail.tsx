import type { ReactNode } from "react";
import type { FormOption, Matchup, MatchupEntry, MatchupTarget, TypeMultiplier } from "../types";
import type { DefenseGroup } from "../matchup";
import type { MessageKey, Params } from "../i18n";
import { damageText, estimateDamage } from "../damage";
import type { CombinedEntry } from "../matchup";
import { MAX_LEVEL, MIN_LEVEL, TIERS, clampLevel, combineRankings, formatEffectiveness, groupDefenses, rankTeam } from "../matchup";
import { AdvantagePill } from "./AdvantagePill";
import { CopyNameButton } from "./CopyNameButton";
import { DangerPill } from "./DangerPill";
import { EvolutionFamily } from "./EvolutionFamily";
import { PokemonSprite, TypeBadge, descriptionTitle, haloClass } from "./common";
import { statTier } from "../statTier";
import { WeaknessChips } from "./WeaknessChips";
import { MoveStatsCells } from "./MoveStatsInfo";
import { pokedexEntryUrl } from "../routes";

type T = (key: MessageKey, params?: Params) => string;

/** Visually separated card grouping one section of the Combate detail. */
export function SectionBox({ label, wide = false, className, children }: {
  label: string;
  wide?: boolean;
  /** Extra classes, e.g. the hero look of the target's data box. */
  className?: string;
  children: ReactNode;
}) {
  const classes = ["battle-box", wide && "battle-box-wide", className].filter(Boolean).join(" ");
  return (
    <section className={classes} aria-label={label}>
      {children}
    </section>
  );
}

interface BattleControlsProps {
  level: number;
  forms: FormOption[];
  form: number;
  onLevelChange: (level: number) => void;
  onFormChange: (form: number) => void;
  t: T;
}

/** Nivel on its own row; Forma (only when the species has several) on its own row below it. */
export function BattleControls({ level, forms, form, onLevelChange, onFormChange, t }: BattleControlsProps) {
  return (
    <div className="battle-controls">
      <label>
        {t("battle.level")}
        <input
          type="range"
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          value={level}
          aria-label={t("battle.levelSlider")}
          onChange={(event) => onLevelChange(clampLevel(Number(event.target.value)))}
        />
        <input
          type="number"
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          value={level}
          aria-label={t("battle.levelNumber")}
          onChange={(event) => onLevelChange(clampLevel(Number(event.target.value)))}
        />
      </label>
      {forms.length > 1 && (
        <label>
          {t("battle.form")}
          <select value={form} aria-label={t("battle.form")} onChange={(event) => onFormChange(Number(event.target.value))}>
            {forms.map((option) => <option key={option.form} value={option.form}>{option.name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

interface BattleDetailProps {
  data: Matchup;
  statNames: string[];
  level: number;
  onLevelChange: (level: number) => void;
  /** Open another species/form (family member click or the Forma select). The level is kept by the caller. */
  onSelect: (species: number, form: number) => void;
  /** The open game; the Pokédex link carries it so the new tab opens the same game. */
  gameId: string;
  t: T;
}

/** The four boxes of one rival (data with level/form controls, weaknesses and strengths, stats, evolution family). */
function rivalBoxes({ data, statNames, level, onLevelChange, onSelect, gameId, t }: RivalProps & { statNames: string[]; gameId: string; t: T }): ReactNode[] {
  const { target } = data;
  const entryUrl = pokedexEntryUrl(target.species, gameId);
  const entryLabel = t("battle.openPokedex", { name: target.speciesName });
  return [
    <SectionBox key="data" label={t("battle.sectionData")} className={`battle-target-box ${haloClass(target.types)}`.trim()}>
      <div className="battle-target">
        <a className="battle-target-link" href={entryUrl} target="_blank" rel="noopener noreferrer" aria-label={entryLabel} title={entryLabel}>
          <PokemonSprite spriteKey={target.spriteKey} label={target.speciesName} size={112} hd />
        </a>
        <div className="battle-target-info">
          <h2>
            <a className="battle-target-link" href={entryUrl} target="_blank" rel="noopener noreferrer" aria-label={entryLabel} title={entryLabel}>
              {target.speciesName}
            </a>
            {target.formName && <span className="muted"> · {target.formName}</span>}
            {" "}<CopyNameButton speciesName={target.speciesName} formName={target.formName} t={t} />
          </h2>
          <div className="battle-types">
            {target.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
          </div>
          <WeaknessChips defenses={target.defenses} t={t} />
          <BattleControls
            level={level}
            forms={target.forms}
            form={target.form}
            onLevelChange={onLevelChange}
            onFormChange={(form) => onSelect(target.species, form)}
            t={t}
          />
        </div>
      </div>
    </SectionBox>,

    <SectionBox key="defenses" label={t("battle.sectionDefenses")}>
      <DefenseProfile defenses={target.defenses} t={t} />
    </SectionBox>,

    <SectionBox key="stats" label={t("battle.sectionStats")}>
      <h3>{t("battle.sectionStats")}</h3>
      <div className="battle-stats-scroll"><table className="battle-stats">
        <thead>
          <tr><th>{t("battle.statsStat")}</th><th>{t("battle.statsBase")}</th><th>{t("battle.statsMin", { level: target.level })}</th><th>{t("battle.statsMax")}</th></tr>
        </thead>
        <tbody>
          {statNames.map((name, index) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td><span className={`dex-stat-value ${statTier(target.baseStats[index] ?? 0)}`}>{target.baseStats[index]}</span></td>
              <td>{target.statRanges[index].min}</td>
              <td>{target.statRanges[index].max}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p className="muted small">{t("battle.rangeHint")}</p>
    </SectionBox>,

    <SectionBox key="family" label={t("battle.family")}>
      <h3>{t("battle.family")}</h3>
      <EvolutionFamily family={target.family} current={target} label={t("battle.family")} t={t} onSelect={onSelect} />
    </SectionBox>,
  ];
}

/** Detail of the selected species: every section sits in its own box, two per row, the ranking last across the full width. */
export function BattleDetail({ data, statNames, level, onLevelChange, onSelect, gameId, t }: BattleDetailProps) {
  const { target } = data;
  return (
    <div className="battle-sections">
      {rivalBoxes({ data, statNames, level, onLevelChange, onSelect, gameId, t })}

      <SectionBox label={t("battle.best")} wide>
        <h3>{t("battle.best")}</h3>
        {data.ranking.length === 0 ? (
          <p className="muted">{t("battle.noParty")}</p>
        ) : (
          <ol className="battle-ranking">
            {rankTeam(data.ranking).map((entry) => <RankingRow key={entry.slot} entry={entry} target={target} t={t} />)}
          </ol>
        )}
      </SectionBox>
    </div>
  );
}

/** One rival of a double battle: its matchup, its own level and what clicking a family member or changing the form does. */
export interface RivalProps {
  data: Matchup;
  level: number;
  onLevelChange: (level: number) => void;
  onSelect: (species: number, form: number) => void;
}

interface DoubleBattleDetailProps {
  rivals: [RivalProps, RivalProps];
  statNames: string[];
  gameId: string;
  t: T;
}

/** Detail of a double battle: one column of sections per rival and one ranking of the party against both across the full width. */
export function DoubleBattleDetail({ rivals, statNames, gameId, t }: DoubleBattleDetailProps) {
  const labels = [t("battle.rival1"), t("battle.rival2")];
  const [first, second] = rivals;
  const combined = combineRankings(first.data.ranking, second.data.ranking);
  return (
    <div className="battle-double">
      <div className="battle-rivals">
        {rivals.map((rival, index) => (
          <div
            key={index}
            className="battle-rival"
            role="group"
            aria-label={t("battle.rivalNamed", { rival: labels[index], name: rival.data.target.speciesName })}
          >
            {rivalBoxes({ ...rival, statNames, gameId, t })}
          </div>
        ))}
      </div>

      <SectionBox label={t("battle.best")} wide>
        <h3>{t("battle.best")}</h3>
        {first.data.ranking.length === 0 ? (
          <p className="muted">{t("battle.noParty")}</p>
        ) : (
          <ol className="battle-ranking">
            {combined.map((entry) => (
              <CombinedRankingRow key={entry.slot} entry={entry} targets={[first.data.target, second.data.target]} labels={labels} t={t} />
            ))}
          </ol>
        )}
      </SectionBox>
    </div>
  );
}

/** The weaknesses and strengths groups of a defensive profile; shared with the species page of the Pokédex. */
export function DefenseProfile({ defenses, t }: { defenses: TypeMultiplier[]; t: T }) {
  const { weaknesses, strengths } = groupDefenses(defenses);
  return (
    <div className="battle-defenses">
      <DefenseSection title={t("battle.weaknesses")} groups={weaknesses} t={t} />
      <DefenseSection title={t("battle.strengths")} groups={strengths} t={t} />
    </div>
  );
}

function DefenseSection({ title, groups, t }: { title: string; groups: DefenseGroup[]; t: T }) {
  return (
    <section className="battle-defense-section" aria-label={title}>
      <h3>{title}</h3>
      <dl>
        {groups.map((group) => (
          <div key={group.multiplier} className="battle-defense-group">
            <dt>{group.label}</dt>
            <dd>
              {group.types.length === 0 ? (
                <span className="muted small">{t("battle.none")}</span>
              ) : (
                group.types.map((type) => <TypeBadge key={type.type} type={type.type} name={type.name} />)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function memberName(entry: MatchupEntry) {
  return entry.nickname && entry.nickname !== entry.speciesName ? `${entry.nickname} (${entry.speciesName})` : entry.speciesName;
}

/** Best move of a member against a target: name, type, stats, effectiveness/STAB and estimated damage. */
function BestMove({ entry, target, t }: { entry: MatchupEntry; target: MatchupTarget; t: T }) {
  const damage = entry.bestMove
    ? estimateDamage({
      level: entry.level, stats: entry.stats, move: entry.bestMove, defense: target.statRanges,
      stab: entry.bestMove.stab, effectiveness: entry.bestMove.effectiveness,
    })
    : null;
  return (
    <div className="battle-row-move">
      {entry.bestMove ? (
        <>
          <span title={descriptionTitle(entry.bestMove.description)}>{entry.bestMove.name}</span>
          <TypeBadge type={entry.bestMove.type} name={entry.bestMove.typeName} />
          <MoveStatsCells category={entry.bestMove.category} power={entry.bestMove.power} accuracy={entry.bestMove.accuracy} t={t} />
          <span className="muted small">
            {formatEffectiveness(entry.bestMove.effectiveness)}{entry.bestMove.stab ? " · STAB" : ""}
          </span>
          <span className="move-damage" title={t("battle.damageHint", { species: target.speciesName, level: target.level })}>
            {`${damageText(damage)} ${t("moves.damageUnit")}`}
          </span>
          <DamageMeter damage={damage} hp={target.statRanges[0]} species={target.speciesName} t={t} />
        </>
      ) : (
        <span className="muted small">{t("battle.noDamage")}</span>
      )}
    </div>
  );
}

/**
 * The estimated damage drawn against the rival's HP: the solid part is the least it can do against the bulkiest
 * rival (minimum damage over maximum HP), the light part the most against the frailest one (maximum over minimum HP).
 * A full bar means it can knock the rival out in one hit.
 */
export function DamageMeter({ damage, hp, species, t }: {
  damage: { min: number; max: number } | null;
  hp: { min: number; max: number } | undefined;
  species: string;
  t: T;
}) {
  if (!damage || !hp || hp.max <= 0 || hp.min <= 0) return null;
  const low = Math.min(100, Math.round((damage.min / hp.max) * 100));
  const high = Math.min(100, Math.round((damage.max / hp.min) * 100));
  return (
    <span className={high >= 100 ? "damage-meter ko" : "damage-meter"} aria-hidden="true" title={t("battle.damageShare", { min: low, max: high, species })}>
      <span className="damage-meter-high" style={{ width: `${high}%` }} />
      <span className="damage-meter-low" style={{ width: `${low}%` }} />
    </span>
  );
}

function RankingRow({ entry, target, t }: { entry: MatchupEntry; target: MatchupTarget; t: T }) {
  const tier = TIERS[entry.tier];
  const tierLabel = t(tier.labelKey);
  return (
    <li className={`battle-row tier-${entry.tier}`}>
      <span className={`tier-arrow tier-${entry.tier}`} role="img" aria-label={tierLabel} title={tierLabel}>{tier.arrow}</span>
      <PokemonSprite spriteKey={entry.spriteKey} label={entry.speciesName} size={48} />
      <div className="battle-row-main">
        <strong>{memberName(entry)}</strong> <CopyNameButton speciesName={entry.speciesName} formName={entry.formName} t={t} />{" "}
        <span className="muted small">{t("slot.level", { level: entry.level })}</span>
        <DangerPill defenseFactor={entry.defenseFactor} t={t} />
        <AdvantagePill bestMove={entry.bestMove} t={t} />
        <div className="battle-types">
          {entry.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
        </div>
      </div>
      <BestMove entry={entry} target={target} t={t} />
    </li>
  );
}

/** A party member against both rivals: the combined tier, then per rival its pills and best move. */
function CombinedRankingRow({ entry, targets, labels, t }: { entry: CombinedEntry; targets: [MatchupTarget, MatchupTarget]; labels: string[]; t: T }) {
  const tier = TIERS[entry.tier];
  const tierLabel = t(tier.labelKey);
  const { first } = entry;
  return (
    <li className={`battle-row battle-row-double tier-${entry.tier}`}>
      <span className={`tier-arrow tier-${entry.tier}`} role="img" aria-label={tierLabel} title={tierLabel}>{tier.arrow}</span>
      <PokemonSprite spriteKey={first.spriteKey} label={first.speciesName} size={48} />
      <div className="battle-row-main">
        <strong>{memberName(first)}</strong> <CopyNameButton speciesName={first.speciesName} formName={first.formName} t={t} />{" "}
        <span className="muted small">{t("slot.level", { level: first.level })}</span>
        <div className="battle-types">
          {first.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
        </div>
      </div>
      <div className="battle-row-rivals">
        {[first, entry.second].map((against, index) => {
          const label = t("battle.rivalNamed", { rival: labels[index], name: targets[index].speciesName });
          return (
            <div key={index} className="battle-row-rival" role="group" aria-label={label}>
              <div className="battle-row-rival-head">
                <span className="muted small">{label}</span>
                <DangerPill defenseFactor={against.defenseFactor} t={t} />
                <AdvantagePill bestMove={against.bestMove} t={t} />
              </div>
              <BestMove entry={against} target={targets[index]} t={t} />
            </div>
          );
        })}
      </div>
    </li>
  );
}
