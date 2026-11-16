import { useCallback, useEffect, useReducer, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "./api";
import { errorNotice, keyNotice, noticeText, type Notice } from "./message";
import type { SlotRef } from "./types";
import { BoxView } from "./components/BoxView";
import { BattleView } from "./components/BattleView";
import { PokemonEditor } from "./components/PokemonEditor";
import { editorKey, editorScopeReducer, initialEditorScope, transferInto } from "./editorKey";
import { BackupsView, GameList, InventoryView, TrainerView } from "./components/OtherViews";
import { ErrorBanner } from "./components/common";
import { LanguageSelect, useI18n } from "./I18nProvider";
import type { MessageKey } from "./i18n";

type View = "boxes" | "battle" | "trainer" | "inventory" | "backups";

const VIEWS: { id: View; label: MessageKey }[] = [
  { id: "boxes", label: "nav.boxes" },
  { id: "battle", label: "nav.battle" },
  { id: "trainer", label: "nav.trainer" },
  { id: "inventory", label: "nav.inventory" },
  { id: "backups", label: "nav.backups" },
];

export function App() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const [saveId, setSaveId] = useState<string | null>(null);
  const [view, setView] = useState<View>("boxes");
  const [box, setBox] = useState(0);
  const [scope, dispatchScope] = useReducer(editorScopeReducer, initialEditorScope);
  const selected = scope.selected;
  const setSelected = useCallback((slot: SlotRef | null) => dispatchScope({ type: "select", slot }), []);
  const [error, setError] = useState<Notice | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [canForce, setCanForce] = useState(false);
  const [busy, setBusy] = useState(false);

  const status = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 10_000 });
  const games = useQuery({ queryKey: ["games"], queryFn: api.games });
  const info = useQuery({ queryKey: ["info", saveId], queryFn: () => api.info(saveId!), enabled: !!saveId });
  const meta = useQuery({ queryKey: ["meta", saveId], queryFn: () => api.meta(saveId!), enabled: !!saveId, staleTime: Infinity });

  const dirty = info.data?.dirty ?? false;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Refreshes everything derived from the open save after an edit. */
  const refresh = useCallback(() => {
    for (const key of ["info", "boxes", "box", "party", "matchup", "pokemon", "legality", "trainer", "inventory"])
      void client.invalidateQueries({ queryKey: [key, saveId] });
    void client.invalidateQueries({ queryKey: ["games"] });
  }, [client, saveId]);

  const clearMessages = () => {
    setError(null);
    setNotice(null);
    setCanForce(false);
  };

  const open = async (gameId: string, reload = false) => {
    clearMessages();
    try {
      const opened = await api.open(gameId, reload);
      client.removeQueries({ predicate: (query) => query.queryKey[1] === opened.id });
      setSaveId(opened.id);
      setBox(opened.info.currentBox);
      setSelected(null);
      setView("boxes");
    } catch (e) {
      setError(errorNotice(e));
    }
  };

  const close = () => {
    clearMessages();
    setSaveId(null);
    setSelected(null);
    void games.refetch();
  };

  const save = async (force: boolean) => {
    if (!saveId) return;
    clearMessages();
    setBusy(true);
    try {
      const result = await api.write(saveId, force);
      setNotice(result.backup ? keyNotice("app.savedBackup", { id: result.backup.id }) : keyNotice("app.saved"));
      refresh();
      void client.invalidateQueries({ queryKey: ["backups"] });
    } catch (e) {
      setError(errorNotice(e));
      setCanForce(true);
    } finally {
      setBusy(false);
    }
  };

  const revert = async () => {
    if (!saveId) return;
    if (dirty && !window.confirm(t("app.confirmDiscard"))) return;
    await open(saveId, true);
    setNotice(keyNotice("app.reloaded"));
  };

  const transfer = async (from: SlotRef, to: SlotRef, copy: boolean) => {
    if (!saveId) return;
    clearMessages();
    try {
      await transferInto(client, dispatchScope, saveId, to, () => (copy ? api.clone(saveId, from, to) : api.move(saveId, from, to)));
    } catch (e) {
      setError(errorNotice(e));
    }
    refresh();
  };

  const errorText = noticeText(error, language);
  const noticeBody = noticeText(notice, language);

  if (!saveId || !info.data) {
    return (
      <div className="app">
        <header className="topbar">
          <span className="brand">Poke Manager</span>
          <span className="spacer" />
          <span className="muted small">{t("app.tagline")}</span>
          <LanguageSelect />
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
        <span className="brand">Poke Manager</span>
        <button type="button" className="game-chip" onClick={close} title={t("app.changeGame")}>
          {info.data.gameName} · {info.data.trainerName} ▾
        </button>
        <nav className="views">
          {VIEWS.filter((v) => v.id !== "inventory" || info.data.hasInventory).map((v) => (
            <button key={v.id} type="button" className={view === v.id ? "active" : ""} onClick={() => setView(v.id)}>
              {t(v.label)}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <span className={dirty ? "save-state dirty" : "save-state"}>{dirty ? t("app.unsaved") : t("app.noPending")}</span>
        <button type="button" disabled={busy} onClick={() => void revert()}>{dirty ? t("app.discard") : t("app.reload")}</button>
        <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void save(false)} title={t("app.saveTitle")}>
          {t("app.saveGame")}
        </button>
        <LanguageSelect />
      </header>

      {status.data?.azaharRunning && (
        <div className="banner banner-warn">{t("app.azaharOpen")}</div>
      )}
      {errorText && (
        <div className="banner banner-error" role="alert">
          <span>{errorText}</span>
          {canForce && <button type="button" onClick={() => void save(true)}>{t("app.saveAnyway")}</button>}
          <button type="button" className="link-button" onClick={clearMessages}>{t("common.close")}</button>
        </div>
      )}
      {noticeBody && (
        <div className="banner banner-ok">
          <span>{noticeBody}</span>
          <button type="button" className="link-button" onClick={() => setNotice(null)}>{t("common.close")}</button>
        </div>
      )}
      {!info.data.checksumsValid && !dirty && (
        <div className="banner banner-warn">{t("app.badChecksums")}</div>
      )}

      <main>
        {view === "boxes" && (
          <div className="boxes-layout">
            <BoxView saveId={saveId} info={info.data} box={box} onBoxChange={setBox} selected={selected} onSelect={setSelected} onTransfer={(from, to, copy) => void transfer(from, to, copy)} />
            {selected && meta.data ? (
              <PokemonEditor key={editorKey(scope) ?? undefined} saveId={saveId} meta={meta.data} loc={selected} onChanged={refresh} />
            ) : (
              <section className="panel editor placeholder">
                <p>{meta.isLoading ? t("app.loadingData") : t("app.selectPokemon")}</p>
                <ErrorBanner message={meta.error ? errorMessage(meta.error) : null} />
              </section>
            )}
          </div>
        )}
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
