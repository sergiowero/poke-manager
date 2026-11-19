import type { MessageKey, Params } from "../i18n";
import type { EvolutionMember, EvolutionStage } from "../types";
import { isSameMember } from "../matchup";
import { PokemonSprite } from "./common";

interface EvolutionFamilyProps {
  family: EvolutionStage[];
  /** The species/form being looked at; its member is highlighted. */
  current: { species: number; form: number };
  label: string;
  t: (key: MessageKey, params?: Params) => string;
  /** When given, every member is a button that calls it; without it the members are static. */
  onSelect?: (species: number, form: number) => void;
}

/** The evolution family by stages: clickable in Combate (with `onSelect`), display-only in the Pokémon editor. */
export function EvolutionFamily({ family, current, label, t, onSelect }: EvolutionFamilyProps) {
  return (
    <ol className="battle-family" aria-label={label}>
      {family.map((stage) => (
        <li key={stage.stage} className="battle-family-stage">
          <ul className="battle-family-members">
            {stage.members.map((member) => (
              <FamilyMember
                key={`${member.species}-${member.form}`}
                member={member}
                t={t}
                current={isSameMember(member, current)}
                onSelect={onSelect && (() => onSelect(member.species, member.form))}
              />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function FamilyMember({ member, current, t, onSelect }: { member: EvolutionMember; current: boolean; t: EvolutionFamilyProps["t"]; onSelect?: () => void }) {
  const label = member.formName ? `${member.speciesName} · ${member.formName}` : member.speciesName;
  const content = (
    <>
      <PokemonSprite spriteKey={member.spriteKey} label={member.speciesName} size={48} />
      <span className="small">{member.speciesName}</span>
      {member.formName && <span className="muted small">{member.formName}</span>}
      {member.evolutionLevel != null && <span className="muted small evolution-level">{t("family.evolutionLevel", { level: member.evolutionLevel })}</span>}
    </>
  );
  return (
    <li>
      {onSelect ? (
        <button type="button" className={current ? "battle-family-member active" : "battle-family-member"} aria-pressed={current} title={label} onClick={onSelect}>
          {content}
        </button>
      ) : (
        <div className={current ? "battle-family-member active" : "battle-family-member"} aria-current={current ? "true" : undefined} title={label}>
          {content}
        </div>
      )}
    </li>
  );
}
