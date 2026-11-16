import type { ReactNode } from "react";
import type { EvolutionMember, FormOption, Matchup, MatchupEntry, TypeMultiplier } from "../types";
import type { DefenseGroup } from "../matchup";
import { MAX_LEVEL, MIN_LEVEL, TIERS, clampLevel, formatEffectiveness, groupDefenses, isSameMember } from "../matchup";
import { DangerPill } from "./DangerPill";
import { PokemonSprite, TypeBadge } from "./common";

/** Visually separated card grouping one section of the Combate detail. */
export function SectionBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="battle-box" aria-label={label}>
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
}

/** Nivel on its own row; Forma (only when the species has several) on its own row below it. */
export function BattleControls({ level, forms, form, onLevelChange, onFormChange }: BattleControlsProps) {
  return (
    <div className="battle-controls">
      <label>
        Nivel
        <input
          type="range"
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          value={level}
          aria-label="Nivel del Pokémon"
          onChange={(event) => onLevelChange(clampLevel(Number(event.target.value)))}
        />
        <input
          type="number"
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          value={level}
          aria-label="Nivel (número)"
          onChange={(event) => onLevelChange(clampLevel(Number(event.target.value)))}
        />
      </label>
      {forms.length > 1 && (
        <label>
          Forma
          <select value={form} aria-label="Forma" onChange={(event) => onFormChange(Number(event.target.value))}>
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
}

/** Detail of the selected species: every section sits in its own box. */
export function BattleDetail({ data, statNames, level, onLevelChange, onSelect }: BattleDetailProps) {
  const { target } = data;
  return (
    <div className="battle-sections">
      <SectionBox label="Datos del Pokémon">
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
            />
          </div>
        </div>
      </SectionBox>

      <SectionBox label="Debilidades y fortalezas">
        <DefenseProfile defenses={target.defenses} />
      </SectionBox>

      <SectionBox label="Familia evolutiva">
        <h3>Familia evolutiva</h3>
        <ol className="battle-family" aria-label="Familia evolutiva">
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

      <SectionBox label="Estadísticas">
        <h3>Estadísticas</h3>
        <table className="battle-stats">
          <thead>
            <tr><th>Estadística</th><th>Base</th><th>Nv. {target.level}: mín</th><th>máx</th></tr>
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
        </table>
        <p className="muted small">Mín: IV 0, EV 0 y naturaleza desfavorable. Máx: IV 31, EV 252 y naturaleza favorable.</p>
      </SectionBox>

      <SectionBox label="Mejor opción de tu equipo">
        <h3>Mejor opción de tu equipo</h3>
        {data.ranking.length === 0 ? (
          <p className="muted">No tienes Pokémon en el equipo</p>
        ) : (
          <ol className="battle-ranking">
            {data.ranking.map((entry) => <RankingRow key={entry.slot} entry={entry} />)}
          </ol>
        )}
      </SectionBox>
    </div>
  );
}

function DefenseProfile({ defenses }: { defenses: TypeMultiplier[] }) {
  const { weaknesses, strengths } = groupDefenses(defenses);
  return (
    <div className="battle-defenses">
      <DefenseSection title="Debilidades" groups={weaknesses} />
      <DefenseSection title="Fortalezas" groups={strengths} />
    </div>
  );
}

function DefenseSection({ title, groups }: { title: string; groups: DefenseGroup[] }) {
  return (
    <section className="battle-defense-section" aria-label={title}>
      <h3>{title}</h3>
      <dl>
        {groups.map((group) => (
          <div key={group.multiplier} className="battle-defense-group">
            <dt>{group.label}</dt>
            <dd>
              {group.types.length === 0 ? (
                <span className="muted small">Ninguna</span>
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

function RankingRow({ entry }: { entry: MatchupEntry }) {
  const tier = TIERS[entry.tier];
  const name = entry.nickname && entry.nickname !== entry.speciesName ? `${entry.nickname} (${entry.speciesName})` : entry.speciesName;
  return (
    <li className={`battle-row tier-${entry.tier}`}>
      <span className={`tier-arrow tier-${entry.tier}`} role="img" aria-label={tier.label} title={tier.label}>{tier.arrow}</span>
      <PokemonSprite spriteKey={entry.spriteKey} label={entry.speciesName} size={48} />
      <div className="battle-row-main">
        <strong>{name}</strong> <span className="muted small">Nv. {entry.level}</span>
        <DangerPill defenseFactor={entry.defenseFactor} />
        <div className="battle-types">
          {entry.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
        </div>
      </div>
      <div className="battle-row-move">
        {entry.bestMove ? (
          <>
            <span>{entry.bestMove.name}</span>
            <TypeBadge type={entry.bestMove.type} name={entry.bestMove.typeName} />
            <span className="muted small">
              {formatEffectiveness(entry.bestMove.effectiveness)}{entry.bestMove.stab ? " · STAB" : ""}
            </span>
          </>
        ) : (
          <span className="muted small">Sin movimientos de daño</span>
        )}
      </div>
    </li>
  );
}
