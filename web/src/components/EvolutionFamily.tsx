import type { MessageKey, Params } from "../i18n";
import type { EvolutionMember, EvolutionStage } from "../types";
import { conditionText } from "../evolutionConditions";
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
  /** With `onSelect`, members for which this returns false stay static (e.g. species the Pokédex does not have). */
  canSelect?: (species: number, form: number) => boolean;
  /** When true, each member shows how its pre-evolution evolves into it (the Pokédex page); otherwise only its level. */
  showConditions?: boolean;
}

/** The evolution family by stages: clickable in Combate (with `onSelect`), display-only in the Pokémon editor. */
export function EvolutionFamily({ family, current, label, t, onSelect, canSelect, showConditions }: EvolutionFamilyProps) {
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
                showConditions={showConditions}
                current={isSameMember(member, current)}
                onSelect={onSelect && (!canSelect || canSelect(member.species, member.form)) ? () => onSelect(member.species, member.form) : undefined}
              />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function FamilyMember({ member, current, t, onSelect, showConditions }: { member: EvolutionMember; current: boolean; t: EvolutionFamilyProps["t"]; onSelect?: () => void; showConditions?: boolean }) {
  const label = member.formName ? `${member.speciesName} · ${member.formName}` : member.speciesName;
  const content = (
    <>
      <PokemonSprite spriteKey={member.spriteKey} label={member.speciesName} size={48} />
      <span className="small">{member.speciesName}</span>
      {member.formName && <span className="muted small">{member.formName}</span>}
      {showConditions ? (
        member.conditions.length > 0 && (
          <ul className="evolution-conditions">
            {member.conditions.map((condition, index) => (
              <li key={index} className="evolution-condition">{conditionText(condition, t)}</li>
            ))}
          </ul>
        )
      ) : member.evolutionLevel != null && <span className="muted small evolution-level">{t("family.evolutionLevel", { level: member.evolutionLevel })}</span>}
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
