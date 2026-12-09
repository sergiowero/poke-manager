import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "./api";
import { errorNotice, noticeText, reloadedNotice, type Notice } from "./message";
import { messagesReducer, noMessages, refreshSave, runSave } from "./flows";
import type { SlotRef } from "./types";
import { BoxView } from "./components/BoxView";
import { BattleView } from "./components/BattleView";
import { PokedexView } from "./components/PokedexView";
import { PokemonEditor, type Tab } from "./components/PokemonEditor";
import { editorKey, editorScopeReducer, initialEditorScope, transferInto } from "./editorKey";
import { BackupsView, GameList, InventoryView, TrainerView } from "./components/OtherViews";
import { ErrorBanner, NoticeBanner } from "./components/common";
import { BrandMark, Icon, type IconName } from "./components/Icon";
import { useI18n } from "./I18nProvider";
import { SettingsMenu } from "./components/SettingsMenu";
import type { MessageKey } from "./i18n";
import { gameFromSearch, type View } from "./routes";
import { RouterContext, useRoute, useRouter } from "./useRoute";

const VIEWS: { id: View; label: MessageKey; icon: IconName }[] = [
  { id: "boxes", label: "nav.boxes", icon: "box" },
  { id: "pokedex", label: "nav.pokedex", icon: "book" },
  { id: "battle", label: "nav.battle", icon: "swords" },
  { id: "trainer", label: "nav.trainer", icon: "user" },
  { id: "inventory", label: "nav.inventory", icon: "backpack" },
  { id: "backups", label: "nav.backups", icon: "archive" },
];

const Brand = () => (
  <span className="brand"><BrandMark /><span className="brand-name">Poke Manager</span></span>
);

/** Where the page starts; only tests need to set it, to draw the open-game screen with messages already showing. */
export interface AppStart {
  saveId?: string | null;
  error?: Notice | null;
  notice?: Notice | null;
  canForce?: boolean;
}

export function App({ start = {} }: { start?: AppStart }) {
  const router = useRouter();
  return (
    <RouterContext.Provider value={router}>
      <AppScreen start={start} />
    </RouterContext.Provider>
  );
}

function AppScreen({ start }: { start: AppStart }) {
  const { route, navigate, correct } = useRoute();
  const router = useRouter();
  const { t, language } = useI18n();
  const client = useQueryClient();
  const [saveId, setSaveId] = useState<string | null>(start.saveId ?? null);
  const [box, setBox] = useState(0);
  const [scope, dispatchScope] = useReducer(editorScopeReducer, initialEditorScope);
  const selected = scope.selected;
  /** Lives here, outside the editor's key, so it survives opening another Pokémon or a transfer. */
  const [editorTab, setEditorTab] = useState<Tab>("main");
  const setSelected = useCallback((slot: SlotRef | null) => dispatchScope({ type: "select", slot }), []);
  const [{ error, notice, canForce }, messages] = useReducer(messagesReducer, {
    ...noMessages, error: start.error ?? null, notice: start.notice ?? null, canForce: start.canForce ?? false,
  });
  const [busy, setBusy] = useState(false);

  const status = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 10_000 });
  const games = useQuery({ queryKey: ["games"], queryFn: api.games });
  const info = useQuery({ queryKey: ["info", saveId], queryFn: () => api.info(saveId!), enabled: !!saveId });
  const meta = useQuery({ queryKey: ["meta", saveId], queryFn: () => api.meta(saveId!), enabled: !!saveId, staleTime: Infinity });

  const dirty = info.data?.dirty ?? false;

  /** The URL names the view; an open game never stays on the game list, and a game without inventory has no such view. */
  const gameOpen = !!saveId && !!info.data;
  const requested = route.view ?? "boxes";
  const view: View = requested === "inventory" && info.data && !info.data.hasInventory ? "boxes" : requested;
  const species = view === "pokedex" ? route.species : null;
  useEffect(() => {
    if (gameOpen) correct({ view, species });
  }, [gameOpen, view, species, correct]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Refreshes everything derived from the open save after an edit. */
  const refresh = useCallback(() => refreshSave(client, saveId), [client, saveId]);

  const clearMessages = () => {
    messages({ type: "clear" });
  };

  const open = async (gameId: string, reload = false) => {
    clearMessages();
    try {
      const opened = await api.open(gameId, reload);
      client.removeQueries({ predicate: (query) => query.queryKey[1] === opened.id });
      setSaveId(opened.id);
      setBox(opened.info.currentBox);
      setSelected(null);
    } catch (e) {
      messages({ type: "error", error: errorNotice(e) });
    }
  };

  /** A link from another tab names the game to open (`?game=`): open it without reloading from disk, then keep only the canonical path. */
  const fromLink = useRef(false);
  useEffect(() => {
    if (fromLink.current) return;
    fromLink.current = true;
    const gameId = gameFromSearch(router.search());
    if (!gameId) return;
    const dropParameter = () => router.replace(router.path());
    if (saveId) dropParameter();
    else void open(gameId).finally(dropParameter);
    // Only the first render decides; later changes of the URL are the app's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    clearMessages();
    setSaveId(null);
    setSelected(null);
    navigate({ view: null, species: null });
    void games.refetch();
  };

  const save = async (force: boolean) => {
    if (!saveId) return;
    setBusy(true);
    const outcome = await runSave(() => api.write(saveId, force), messages);
    if (!outcome.error) {
      refresh();
      void client.invalidateQueries({ queryKey: ["backups"] });
    }
    setBusy(false);
  };

  const revert = async () => {
    if (!saveId) return;
    if (dirty && !window.confirm(t("app.confirmDiscard"))) return;
    await open(saveId, true);
    messages({ type: "notice", notice: reloadedNotice() });
  };

  const transfer = async (from: SlotRef, to: SlotRef, copy: boolean) => {
    if (!saveId) return;
    clearMessages();
    try {
      await transferInto(client, dispatchScope, saveId, to, () => (copy ? api.clone(saveId, from, to) : api.move(saveId, from, to)));
    } catch (e) {
      messages({ type: "error", error: errorNotice(e) });
    }
    refresh();
  };

  const errorText = noticeText(error, language);

  if (!saveId || !info.data) {
    return (
      <div className="app">
        <header className="topbar">
          <Brand />
          <span className="spacer" />
          <span className="muted small">{t("app.tagline")}</span>
          <SettingsMenu />
        </header>
        <main>
          <GameList status={status.data} games={games.data} loading={games.isLoading} onOpen={(id) => void open(id)}
            error={errorText ?? (games.error ? errorMessage(games.error) : null)} />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <button type="button" className={`game-chip version-${info.data.version}`} onClick={close} title={t("app.changeGame")}>
          <span className="chip-icon"><Icon name="gamepad" size={15} /></span>
          {info.data.gameName} · {info.data.trainerName} ▾
        </button>
        <nav className="views">
          {VIEWS.filter((v) => v.id !== "inventory" || info.data.hasInventory).map((v) => (
            <button key={v.id} type="button" className={view === v.id ? "active" : ""} onClick={() => {
              if (view !== v.id) navigate({ view: v.id, species: null });
            }} aria-current={view === v.id ? "page" : undefined}>
              <Icon name={v.icon} />
              {t(v.label)}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <span className={dirty ? "save-state dirty" : "save-state"}>{dirty ? t("app.unsaved") : t("app.noPending")}</span>
        <button type="button" disabled={busy} onClick={() => void revert()}>
          <Icon name={dirty ? "undo" : "refresh"} />
          {dirty ? t("app.discard") : t("app.reload")}
        </button>
        <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void save(false)} title={t("app.saveTitle")}>
          <Icon name="save" />
          {t("app.saveGame")}
        </button>
        <SettingsMenu />
      </header>

      {status.data?.azaharRunning && (
        <div className="banner banner-warn"><Icon name="alert" size={18} /><span>{t("app.azaharOpen")}</span></div>
      )}
      {status.data?.melonDsRunning && (
        <div className="banner banner-warn"><Icon name="alert" size={18} /><span>{t("app.melonDsOpen")}</span></div>
      )}
      <NoticeBanner kind="error" message={error} onDismiss={clearMessages}>
        {canForce && <button type="button" onClick={() => void save(true)}><Icon name="save" />{t("app.saveAnyway")}</button>}
      </NoticeBanner>
      <NoticeBanner kind="ok" message={notice} onDismiss={() => messages({ type: "dismissNotice" })} />
      {!info.data.checksumsValid && !dirty && (
        <div className="banner banner-warn"><Icon name="alert" size={18} /><span>{t("app.badChecksums")}</span></div>
      )}

      <main>
        {view === "boxes" && (
          <div className="boxes-layout">
            <BoxView saveId={saveId} info={info.data} box={box} onBoxChange={setBox} selected={selected} onSelect={setSelected} onTransfer={(from, to, copy) => void transfer(from, to, copy)} types={meta.data?.types} />
            {selected && meta.data ? (
              <PokemonEditor key={editorKey(scope) ?? undefined} saveId={saveId} meta={meta.data} loc={selected} tab={editorTab} onTabChange={setEditorTab} onChanged={refresh}
                onOpenPokedex={(species) => navigate({ view: "pokedex", species })} />
            ) : (
              <section className="panel editor placeholder">
                <span className="placeholder-icon"><Icon name={meta.isLoading ? "clock" : "sparkles"} size={26} /></span>
                <p>{meta.isLoading ? t("app.loadingData") : t("app.selectPokemon")}</p>
                <ErrorBanner message={meta.error ? errorMessage(meta.error) : null} />
              </section>
            )}
          </div>
        )}
        {view === "pokedex" && (meta.data
          ? <PokedexView key={saveId} saveId={saveId} meta={meta.data} />
          : <section className="panel placeholder"><p>{meta.isLoading ? t("app.loadingData") : t("app.dataFailed")}</p></section>)}
        {view === "battle" && (meta.data
          ? <BattleView saveId={saveId} meta={meta.data} />
          : <section className="panel placeholder"><p>{meta.isLoading ? t("app.loadingData") : t("app.dataFailed")}</p></section>)}
        {view === "trainer" && <TrainerView key={saveId} saveId={saveId} onChanged={refresh} />}
        {view === "inventory" && <InventoryView saveId={saveId} onChanged={refresh} />}
        {view === "backups" && <BackupsView gameId={saveId} onRestored={close} />}
      </main>
    </div>
  );
}
