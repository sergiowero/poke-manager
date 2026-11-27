import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import { useT } from "../I18nProvider";
import { DEFAULT_LEVEL } from "../matchup";
import { filterEntries, orderEntries, type CaptureFilter, type DexMode } from "../pokedex";
import type { Meta } from "../types";
import { useRoute } from "../useRoute";
import { ErrorBanner } from "./common";
import { PokedexDetailPage } from "./PokedexDetail";
import { PokedexList, type ViewMode } from "./PokedexList";
import { TypeFilter } from "./TypeFilter";
import { Icon } from "./Icon";

/**
 * Pokédex tab: the species of the open game with filters and two ways to see them, and a page per species.
 * Everything the user chose (filters, numbering, view) lives here, so opening a species and coming back leaves the list as it was;
 * the page scroll too: it is remembered when a species is opened (the detail starts at the top) and restored on Back.
 */
export function PokedexView({ saveId, meta }: { saveId: string; meta: Pick<Meta, "types" | "statNames"> }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [types, setTypes] = useState<number[]>([]);
  const [region, setRegion] = useState("");
  const [capture, setCapture] = useState<CaptureFilter>("all");
  const [chosenMode, setMode] = useState<DexMode>("regional");
  const [view, setView] = useState<ViewMode>("cards");
  /** The level of the stat ranges is shared by every species page while this view stays mounted. */
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  /** The form chosen on a species page; opening another species starts again at its base form. */
  const [chosenForm, setChosenForm] = useState<{ species: number | null; form: number }>({ species: null, form: 0 });
  const { route, navigate, goBackTo } = useRoute();
  /** The species page is part of the URL (/pokedex/{n}), so the browser's Back button closes it. */
  const selected = route.species;
  const form = chosenForm.species === selected ? chosenForm.form : 0;
  /** Where the page was scrolled when the last species was opened; null while no species is open. */
  const savedScroll = useRef<number | null>(null);
  const setSelected = useCallback((species: number | null) => {
    if (species === null) goBackTo({ view: "pokedex", species: null });
    else {
      if (selected === null) savedScroll.current = window.scrollY;
      navigate({ view: "pokedex", species });
    }
  }, [navigate, goBackTo, selected]);
  useLayoutEffect(() => {
    if (selected !== null) {
      window.scrollTo(0, 0);
    } else if (savedScroll.current !== null) {
      window.scrollTo(0, savedScroll.current);
      savedScroll.current = null;
    }
  }, [selected]);

  const dex = useQuery({ queryKey: ["pokedex", saveId], queryFn: () => api.pokedex(saveId) });
  const detail = useQuery({
    queryKey: ["pokedexDetail", saveId, selected, form, level],
    queryFn: () => api.pokedexDetail(saveId, selected!, form, level),
    enabled: selected !== null,
    placeholderData: keepPreviousData,
  });

  // A game without a regional dex only has the national numbering, whatever was chosen before.
  const main = dex.data?.dexes.find((entry) => entry.main) ?? dex.data?.dexes.find((entry) => entry.id !== "national");
  const national = dex.data?.dexes.find((entry) => entry.id === "national");
  const hasRegional = !!main && main.id !== "national";
  const mode: DexMode = hasRegional ? chosenMode : "national";

  const entries = useMemo(
    () => (dex.data ? filterEntries(orderEntries(dex.data.entries, mode), { query, types, region, capture }) : []),
    [dex.data, mode, query, types, region, capture],
  );

  const dexSpecies = useMemo(() => new Set(dex.data?.entries.map((entry) => entry.species)), [dex.data]);

  if (selected !== null) {
    return (
      <section className="panel pokedex">
        <ErrorBanner message={detail.error ? errorMessage(detail.error) : null} />
        {detail.data && detail.data.species === selected ? (
          <PokedexDetailPage detail={detail.data} statNames={meta.statNames} level={level} onLevelChange={setLevel}
            onFormChange={(next) => setChosenForm({ species: selected, form: next })} onBack={() => setSelected(null)}
            onOpenSpecies={setSelected} canOpen={(species) => dexSpecies.has(species)} />
        ) : (
          <>
            <button type="button" className="dex-back" onClick={() => setSelected(null)}>{t("pokedex.back")}</button>
            {!detail.error && <p className="muted">{t("pokedex.loading")}</p>}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="panel pokedex">
      <h2 className="section-title"><Icon name="book" size={20} />{t("pokedex.title")}</h2>
      <ErrorBanner message={dex.error ? errorMessage(dex.error) : null} />
      {dex.isLoading && <p className="muted">{t("pokedex.loading")}</p>}
      {dex.data && (
        <>
          <div className="dex-controls">
            <input
              type="search"
              className="dex-query"
              placeholder={t("pokedex.searchPlaceholder")}
              aria-label={t("pokedex.searchLabel")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <label>
              {t("pokedex.dexLabel")}
              <select className="dex-mode" value={mode} aria-label={t("pokedex.dexLabel")} onChange={(event) => setMode(event.target.value as DexMode)}>
                {hasRegional && <option value="regional">{main.name}</option>}
                <option value="national">{national?.name ?? "National"}</option>
              </select>
            </label>
            <label>
              {t("pokedex.regionLabel")}
              <select className="dex-region-filter" value={region} aria-label={t("pokedex.regionLabel")} onChange={(event) => setRegion(event.target.value)}>
                <option value="">{t("pokedex.allRegions")}</option>
                {dex.data.regions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>
            <label>
              {t("pokedex.captureLabel")}
              <select className="dex-capture-filter" value={capture} aria-label={t("pokedex.captureLabel")} onChange={(event) => setCapture(event.target.value as CaptureFilter)}>
                <option value="all">{t("pokedex.captureAll")}</option>
                <option value="caught">{t("pokedex.captureCaught")}</option>
                <option value="missing">{t("pokedex.captureMissing")}</option>
              </select>
            </label>
            <div className="dex-view-switch" role="group" aria-label={t("pokedex.viewLabel")}>
              {(["cards", "list"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`dex-view-${option}${view === option ? " active" : ""}`}
                  aria-pressed={view === option}
                  onClick={() => setView(option)}
                >
                  <Icon name={option === "cards" ? "grid" : "list"} size={15} />
                  {t(option === "cards" ? "pokedex.viewCards" : "pokedex.viewList")}
                </button>
              ))}
            </div>
          </div>
          <TypeFilter className="dex-type-filter" types={meta.types} selected={types} onChange={setTypes} />
          <p className="muted small dex-count">{t("pokedex.count", { shown: entries.length, total: dex.data.entries.length, caught: dex.data.caughtCount })}</p>
          {entries.length === 0 ? (
            <p className="muted dex-empty" role="status">{t("pokedex.empty")}</p>
          ) : (
            <PokedexList entries={entries} mode={mode} view={view} onOpen={setSelected} />
          )}
        </>
      )}
    </section>
  );
}
