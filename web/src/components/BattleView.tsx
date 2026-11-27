import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { Meta } from "../types";
import { DEFAULT_LEVEL, MAX_SEARCH_RESULTS, searchSpecies } from "../matchup";
import { useT } from "../I18nProvider";
import { BattleDetail } from "./BattleDetail";
import { ErrorBanner, PokemonSprite } from "./common";
import { TypeFilter } from "./TypeFilter";
import { Icon } from "./Icon";

interface Selection {
  species: number;
  form: number;
}

/** Battle tab: look up a species and see which party member fights it best. Read-only. */
export function BattleView({ saveId, meta }: { saveId: string; meta: Meta }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  const [typeFilter, setTypeFilter] = useState<number[]>([]);

  // One more than shown, to know whether the list was cut.
  const found = useMemo(() => searchSpecies(meta.species, query, MAX_SEARCH_RESULTS + 1, typeFilter), [meta.species, query, typeFilter]);
  const truncated = found.length > MAX_SEARCH_RESULTS;
  const results = truncated ? found.slice(0, MAX_SEARCH_RESULTS) : found;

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
        <h2 className="section-title"><Icon name="search" size={18} />{t("battle.searchTitle")}</h2>
        <input
          type="search"
          className="battle-query"
          placeholder={t("battle.placeholder")}
          aria-label={t("battle.searchLabel")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <TypeFilter className="battle-type-filter" types={meta.types} selected={typeFilter} onChange={setTypeFilter} />
        {query.trim() === "" && typeFilter.length === 0 ? (
          <p className="muted small">{t("battle.searchHelp")}</p>
        ) : results.length === 0 ? (
          <p className="muted">{t("common.noResults")}</p>
        ) : (
          <>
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
          {truncated && <p className="muted small" role="status">{t("battle.moreResults", { count: MAX_SEARCH_RESULTS })}</p>}
          </>
        )}
      </section>

      <section className="panel battle-detail">
        {!selection && <div className="placeholder"><span className="placeholder-icon"><Icon name="swords" size={26} /></span><p>{t("battle.choose")}</p></div>}
        <ErrorBanner message={matchup.error ? errorMessage(matchup.error) : null} />
        {selection && !data && !matchup.error && <p className="muted">{t("battle.calculating")}</p>}
        {selection && data && (
          <BattleDetail
            data={data}
            statNames={meta.statNames}
            level={level}
            onLevelChange={setLevel}
            onSelect={(species, form) => setSelection({ species, form })}
            gameId={saveId}
            t={t}
          />
        )}
      </section>
    </div>
  );
}
