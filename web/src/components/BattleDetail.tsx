import type { ReactNode } from "react";
import type { EvolutionMember, FormOption, Matchup, MatchupEntry, TypeMultiplier } from "../types";
import type { DefenseGroup } from "../matchup";
import type { MessageKey, Params } from "../i18n";
import { MAX_LEVEL, MIN_LEVEL, TIERS, clampLevel, formatEffectiveness, groupDefenses, isSameMember, rankTeam } from "../matchup";
import { AdvantagePill } from "./AdvantagePill";
import { DangerPill } from "./DangerPill";
import { PokemonSprite, TypeBadge } from "./common";
import { MoveStatsCells } from "./MoveStatsInfo";

type T = (key: MessageKey, params?: Params) => string;

/** Visually separated card grouping one section of the Combate detail. */
export function SectionBox({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? "battle-box battle-box-wide" : "battle-box"} aria-label={label}>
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
  t: T;
}

/** Detail of the selected species: every section sits in its own box, two per row, the ranking last across the full width. */
export function BattleDetail({ data, statNames, level, onLevelChange, onSelect, t }: BattleDetailProps) {
  const { target } = data;
  return (
    <div className="battle-sections">
      <SectionBox label={t("battle.sectionData")}>
        <div className="battle-target">
          <PokemonSprite spriteKey={target.spriteKey} label={target.speciesName} size={112} />
          <div className="battle-target-info">
            <h2>
              {target.speciesName}
              {target.formName && <span className="muted"> · {target.formName}</span>}
            </h2>
            <div className="battle-types">
              {target.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
            </div>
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
      </SectionBox>

      <SectionBox label={t("battle.sectionDefenses")}>
        <DefenseProfile defenses={target.defenses} t={t} />
      </SectionBox>

      <SectionBox label={t("battle.sectionStats")}>
        <h3>{t("battle.sectionStats")}</h3>
        <div className="battle-stats-scroll"><table className="battle-stats">
          <thead>
            <tr><th>{t("battle.statsStat")}</th><th>{t("battle.statsBase")}</th><th>{t("battle.statsMin", { level: target.level })}</th><th>{t("battle.statsMax")}</th></tr>
          </thead>
          <tbody>
            {statNames.map((name, index) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{target.baseStats[index]}</td>
                <td>{target.statRanges[index].min}</td>
                <td>{target.statRanges[index].max}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="muted small">{t("battle.rangeHint")}</p>
      </SectionBox>

      <SectionBox label={t("battle.family")}>
        <h3>{t("battle.family")}</h3>
        <ol className="battle-family" aria-label={t("battle.family")}>
          {target.family.map((stage) => (
            <li key={stage.stage} className="battle-family-stage">
              <ul className="battle-family-members">
                {stage.members.map((member) => (
                  <FamilyMember
                    key={`${member.species}-${member.form}`}
                    member={member}
                    current={isSameMember(member, target)}
                    onSelect={() => onSelect(member.species, member.form)}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </SectionBox>

      <SectionBox label={t("battle.best")} wide>
        <h3>{t("battle.best")}</h3>
        {data.ranking.length === 0 ? (
          <p className="muted">{t("battle.noParty")}</p>
        ) : (
          <ol className="battle-ranking">
            {rankTeam(data.ranking).map((entry) => <RankingRow key={entry.slot} entry={entry} t={t} />)}
          </ol>
        )}
      </SectionBox>
    </div>
  );
}

function DefenseProfile({ defenses, t }: { defenses: TypeMultiplier[]; t: T }) {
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

function FamilyMember({ member, current, onSelect }: { member: EvolutionMember; current: boolean; onSelect: () => void }) {
  const label = member.formName ? `${member.speciesName} · ${member.formName}` : member.speciesName;
  return (
    <li>
      <button type="button" className={current ? "active" : ""} aria-pressed={current} title={label} onClick={onSelect}>
        <PokemonSprite spriteKey={member.spriteKey} label={member.speciesName} size={48} />
        <span className="small">{member.speciesName}</span>
        {member.formName && <span className="muted small">{member.formName}</span>}
      </button>
    </li>
  );
}

function RankingRow({ entry, t }: { entry: MatchupEntry; t: T }) {
  const tier = TIERS[entry.tier];
  const tierLabel = t(tier.labelKey);
  const name = entry.nickname && entry.nickname !== entry.speciesName ? `${entry.nickname} (${entry.speciesName})` : entry.speciesName;
  return (
    <li className={`battle-row tier-${entry.tier}`}>
      <span className={`tier-arrow tier-${entry.tier}`} role="img" aria-label={tierLabel} title={tierLabel}>{tier.arrow}</span>
      <PokemonSprite spriteKey={entry.spriteKey} label={entry.speciesName} size={48} />
      <div className="battle-row-main">
        <strong>{name}</strong> <span className="muted small">{t("slot.level", { level: entry.level })}</span>
        <DangerPill defenseFactor={entry.defenseFactor} t={t} />
        <AdvantagePill bestMove={entry.bestMove} t={t} />
        <div className="battle-types">
          {entry.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
        </div>
      </div>
      <div className="battle-row-move">
        {entry.bestMove ? (
          <>
            <span>{entry.bestMove.name}</span>
            <TypeBadge type={entry.bestMove.type} name={entry.bestMove.typeName} />
            <MoveStatsCells category={entry.bestMove.category} power={entry.bestMove.power} accuracy={entry.bestMove.accuracy} t={t} />
            <span className="muted small">
              {formatEffectiveness(entry.bestMove.effectiveness)}{entry.bestMove.stab ? " · STAB" : ""}
            </span>
          </>
        ) : (
          <span className="muted small">{t("battle.noDamage")}</span>
        )}
      </div>
    </li>
  );
}
