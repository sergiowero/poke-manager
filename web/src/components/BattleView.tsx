import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { EvolutionMember, Meta, MatchupEntry, TypeMultiplier } from "../types";
import type { DefenseGroup } from "../matchup";
import { DEFAULT_LEVEL, MAX_LEVEL, MIN_LEVEL, TIERS, clampLevel, dangerPill, formatEffectiveness, groupDefenses, isSameMember, searchSpecies } from "../matchup";
import { ErrorBanner, PokemonSprite, TypeBadge } from "./common";

interface Selection {
  species: number;
  form: number;
}

/** "Combate" tab: look up a species and see which party member fights it best. Read-only. */
export function BattleView({ saveId, meta }: { saveId: string; meta: Meta }) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [level, setLevel] = useState(DEFAULT_LEVEL);

  const results = useMemo(() => searchSpecies(meta.species, query), [meta.species, query]);

  const matchup = useQuery({
    queryKey: ["matchup", saveId, selection?.species, selection?.form, level],
    queryFn: () => api.matchup(saveId, selection!.species, selection!.form, level),
    enabled: !!selection,
    placeholderData: keepPreviousData,
  });
  const data = selection ? matchup.data : undefined;

  return (
    <div className="battle-layout">
      <section className="panel battle-search">
        <h2>Buscar Pokémon</h2>
        <input
          type="search"
          className="battle-query"
          placeholder="Nombre del Pokémon…"
          aria-label="Buscar Pokémon por nombre"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.trim() === "" ? (
          <p className="muted small">Escribe el nombre de un Pokémon para ver sus datos y qué miembro de tu equipo le planta mejor cara.</p>
        ) : results.length === 0 ? (
          <p className="muted">Sin resultados</p>
        ) : (
          <ul className="battle-results">
            {results.map((species) => (
              <li key={species.id}>
                <button
                  type="button"
                  className={selection?.species === species.id ? "active" : ""}
                  onClick={() => setSelection({ species: species.id, form: 0 })}
                >
                  <PokemonSprite spriteKey={species.spriteKey} label={species.name} size={40} />
                  <span>{species.name}</span>
                  <span className="muted small">#{species.id}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel battle-detail">
        {!selection && <p className="muted">Elige un Pokémon en la búsqueda para empezar.</p>}
        <ErrorBanner message={matchup.error ? errorMessage(matchup.error) : null} />
        {selection && !data && !matchup.error && <p className="muted">Calculando…</p>}
        {selection && data && (
          <>
            <div className="battle-target">
              <PokemonSprite spriteKey={data.target.spriteKey} label={data.target.speciesName} size={112} />
              <div className="battle-target-info">
                <h2>
                  {data.target.speciesName}
                  {data.target.formName && <span className="muted"> · {data.target.formName}</span>}
                </h2>
                <div className="battle-types">
                  {data.target.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}
                </div>
                <div className="battle-controls">
                  <label>
                    Nivel
                    <input
                      type="range"
                      min={MIN_LEVEL}
                      max={MAX_LEVEL}
                      value={level}
                      aria-label="Nivel del Pokémon"
                      onChange={(event) => setLevel(clampLevel(Number(event.target.value)))}
                    />
                    <input
                      type="number"
                      min={MIN_LEVEL}
                      max={MAX_LEVEL}
                      value={level}
                      aria-label="Nivel (número)"
                      onChange={(event) => setLevel(clampLevel(Number(event.target.value)))}
                    />
                  </label>
                  {data.target.forms.length > 1 && (
                    <label>
                      Forma
                      <select
                        value={data.target.form}
                        aria-label="Forma"
                        onChange={(event) => setSelection({ species: selection.species, form: Number(event.target.value) })}
                      >
                        {data.target.forms.map((form) => <option key={form.form} value={form.form}>{form.name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            </div>

            <DefenseProfile defenses={data.target.defenses} />

            <h3>Familia evolutiva</h3>
            <ol className="battle-family" aria-label="Familia evolutiva">
              {data.target.family.map((stage) => (
                <li key={stage.stage} className="battle-family-stage">
                  <ul className="battle-family-members">
                    {stage.members.map((member) => (
                      <FamilyMember
                        key={`${member.species}-${member.form}`}
                        member={member}
                        current={isSameMember(member, data.target)}
                        onSelect={() => setSelection({ species: member.species, form: member.form })}
                      />
                    ))}
                  </ul>
                </li>
              ))}
            </ol>

            <table className="battle-stats">
              <thead>
                <tr><th>Estadística</th><th>Base</th><th>Nv. {data.target.level}: mín</th><th>máx</th></tr>
              </thead>
              <tbody>
                {meta.statNames.map((name, index) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>{data.target.baseStats[index]}</td>
                    <td>{data.target.statRanges[index].min}</td>
                    <td>{data.target.statRanges[index].max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">Mín: IV 0, EV 0 y naturaleza desfavorable. Máx: IV 31, EV 252 y naturaleza favorable.</p>

            <h3>Mejor opción de tu equipo</h3>
            {data.ranking.length === 0 ? (
              <p className="muted">No tienes Pokémon en el equipo</p>
            ) : (
              <ol className="battle-ranking">
                {data.ranking.map((entry) => <RankingRow key={entry.slot} entry={entry} />)}
              </ol>
            )}
          </>
        )}
      </section>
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
  const danger = dangerPill(entry.defenseFactor);
  const name = entry.nickname && entry.nickname !== entry.speciesName ? `${entry.nickname} (${entry.speciesName})` : entry.speciesName;
  return (
    <li className={`battle-row tier-${entry.tier}`}>
      <span className={`tier-arrow tier-${entry.tier}`} role="img" aria-label={tier.label} title={tier.label}>{tier.arrow}</span>
      <PokemonSprite spriteKey={entry.spriteKey} label={entry.speciesName} size={48} />
      <div className="battle-row-main">
        <strong>{name}</strong> <span className="muted small">Nv. {entry.level}</span>
        {danger && <span className="danger-pill" title={danger.label} aria-label={danger.label}>{danger.text}</span>}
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
