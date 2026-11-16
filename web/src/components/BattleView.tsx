import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { Meta } from "../types";
import { DEFAULT_LEVEL, searchSpecies } from "../matchup";
import { BattleDetail } from "./BattleDetail";
import { ErrorBanner, PokemonSprite } from "./common";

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
          <BattleDetail
            data={data}
            statNames={meta.statNames}
            level={level}
            onLevelChange={setLevel}
            onSelect={(species, form) => setSelection({ species, form })}
          />
        )}
      </section>
    </div>
  );
}
