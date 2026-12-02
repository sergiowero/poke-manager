import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { Meta } from "../types";
import { DEFAULT_LEVEL, MAX_SEARCH_RESULTS, searchSpecies } from "../matchup";
import { useT } from "../I18nProvider";
import { BattleDetail, DoubleBattleDetail } from "./BattleDetail";
import { ErrorBanner, PokemonSprite } from "./common";
import { TypeFilter } from "./TypeFilter";
import { Icon } from "./Icon";

interface Selection {
  species: number;
  form: number;
}

type Slot = 0 | 1;

/** The matchup of one rival slot; nothing is requested while the slot is empty. */
function useRivalMatchup(saveId: string, rival: Selection | null, level: number) {
  const query = useQuery({
    queryKey: ["matchup", saveId, rival?.species, rival?.form, level],
    queryFn: () => api.matchup(saveId, rival!.species, rival!.form, level),
    enabled: !!rival,
    placeholderData: keepPreviousData,
  });
  return { data: rival ? query.data : undefined, error: query.error };
}

/**
 * Battle tab: look up a species (or two, for a double battle) and see which party member fights it best. Read-only.
 * Rival 1 is required; Rival 2 is optional and each keeps its own level and form.
 */
export function BattleView({ saveId, meta }: { saveId: string; meta: Meta }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [rivals, setRivals] = useState<[Selection | null, Selection | null]>([null, null]);
  const [levels, setLevels] = useState<[number, number]>([DEFAULT_LEVEL, DEFAULT_LEVEL]);
  const [active, setActive] = useState<Slot>(0);
  const [typeFilter, setTypeFilter] = useState<number[]>([]);

  const fill = (slot: Slot, selection: Selection) => setRivals((current) => (slot === 0 ? [selection, current[1]] : [current[0], selection]));
  const setLevel = (slot: Slot, level: number) => setLevels((current) => (slot === 0 ? [level, current[1]] : [current[0], level]));
  // Rival 2 can only be filled once Rival 1 is.
  const fillActive = (selection: Selection) => fill(active === 1 && rivals[0] ? 1 : 0, selection);
  const removeSecond = () => {
    setRivals((current) => [current[0], null]);
    setLevel(1, DEFAULT_LEVEL);
    setActive(0);
  };

  const speciesById = useMemo(() => new Map(meta.species.map((species) => [species.id, species])), [meta.species]);
  const [first, second] = rivals;
  const double = !!first && !!second;

  // One more than shown, to know whether the list was cut.
  const found = useMemo(() => searchSpecies(meta.species, query, MAX_SEARCH_RESULTS + 1, typeFilter), [meta.species, query, typeFilter]);
  const truncated = found.length > MAX_SEARCH_RESULTS;
  const results = truncated ? found.slice(0, MAX_SEARCH_RESULTS) : found;

  const firstMatchup = useRivalMatchup(saveId, first, levels[0]);
  const secondMatchup = useRivalMatchup(saveId, second, levels[1]);
  const errors = [firstMatchup.error, secondMatchup.error].filter((error) => error != null);

  return (
    <div className="battle-layout">
      <section className="panel battle-search">
        <h2 className="section-title"><Icon name="search" size={18} />{t("battle.searchTitle")}</h2>
        <div className="battle-slots" role="group" aria-label={t("battle.rivals")}>
          {([0, 1] as Slot[]).map((slot) => {
            const rival = rivals[slot];
            const species = rival ? speciesById.get(rival.species) : undefined;
            const disabled = slot === 1 && !first;
            return (
              <div key={slot} className="battle-slot-wrap">
                <button
                  type="button"
                  className={`battle-slot${active === slot ? " active" : ""}`}
                  aria-pressed={active === slot}
                  disabled={disabled}
                  onClick={() => setActive(slot)}
                >
                  <strong className="small">{t(slot === 0 ? "battle.rival1" : "battle.rival2")}</strong>
                  {rival ? (
                    <>
                      <PokemonSprite spriteKey={species?.spriteKey ?? "unknown"} label={species?.name ?? ""} size={32} />
                      <span>{species?.name ?? `#${rival.species}`}</span>
                    </>
                  ) : (
                    <span className="muted small">{t(slot === 0 ? "battle.rivalEmpty" : "battle.rival2Add")}</span>
                  )}
                </button>
                {slot === 1 && second && (
                  <button type="button" className="battle-slot-clear" aria-label={t("battle.rival2Clear")} title={t("battle.rival2Clear")} onClick={removeSecond}>×</button>
                )}
              </div>
            );
          })}
        </div>
        {first && <p className="muted small">{t("battle.rivalHint")}</p>}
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
                  className={rivals[active]?.species === species.id ? "active" : ""}
                  onClick={() => fillActive({ species: species.id, form: 0 })}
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
        {!first && <div className="placeholder"><span className="placeholder-icon"><Icon name="swords" size={26} /></span><p>{t("battle.choose")}</p></div>}
        <ErrorBanner message={errors.length > 0 ? errorMessage(errors[0]) : null} />
        {first && !double && firstMatchup.data && (
          <BattleDetail
            data={firstMatchup.data}
            statNames={meta.statNames}
            level={levels[0]}
            onLevelChange={(level) => setLevel(0, level)}
            onSelect={(species, form) => fill(0, { species, form })}
            gameId={saveId}
            t={t}
          />
        )}
        {double && !errors.length && (!firstMatchup.data || !secondMatchup.data) && <p className="muted">{t("battle.calculating")}</p>}
        {double && !errors.length && firstMatchup.data && secondMatchup.data && (
          <DoubleBattleDetail
            rivals={[
              { data: firstMatchup.data, level: levels[0], onLevelChange: (level) => setLevel(0, level), onSelect: (species, form) => fill(0, { species, form }) },
              { data: secondMatchup.data, level: levels[1], onLevelChange: (level) => setLevel(1, level), onSelect: (species, form) => fill(1, { species, form }) },
            ]}
            statNames={meta.statNames}
            gameId={saveId}
            t={t}
          />
        )}
        {first && !double && !firstMatchup.data && !firstMatchup.error && <p className="muted">{t("battle.calculating")}</p>}
      </section>
    </div>
  );
}
