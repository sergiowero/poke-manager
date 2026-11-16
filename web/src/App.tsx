import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "./api";
import type { SlotRef } from "./types";
import { BoxView } from "./components/BoxView";
import { BattleView } from "./components/BattleView";
import { PokemonEditor } from "./components/PokemonEditor";
import { BackupsView, GameList, InventoryView, TrainerView } from "./components/OtherViews";
import { ErrorBanner } from "./components/common";

type View = "boxes" | "battle" | "trainer" | "inventory" | "backups";

const VIEWS: { id: View; label: string }[] = [
  { id: "boxes", label: "Cajas" },
  { id: "battle", label: "Combate" },
  { id: "trainer", label: "Entrenador" },
  { id: "inventory", label: "Mochila" },
  { id: "backups", label: "Backups" },
];

export function App() {
  const client = useQueryClient();
  const [saveId, setSaveId] = useState<string | null>(null);
  const [view, setView] = useState<View>("boxes");
  const [box, setBox] = useState(0);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
      setError(errorMessage(e));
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
      setNotice(result.backup
        ? `Partida guardada. Backup previo: ${result.backup.id}.`
        : "Partida guardada.");
      refresh();
      void client.invalidateQueries({ queryKey: ["backups"] });
    } catch (e) {
      setError(errorMessage(e));
      setCanForce(true);
    } finally {
      setBusy(false);
    }
  };

  const revert = async () => {
    if (!saveId) return;
    if (dirty && !window.confirm("¿Descartar todos los cambios sin guardar y volver a cargar la partida del disco?")) return;
    await open(saveId, true);
    setNotice("Partida recargada desde el disco.");
  };

  const transfer = async (from: SlotRef, to: SlotRef, copy: boolean) => {
    if (!saveId) return;
    clearMessages();
    try {
      await (copy ? api.clone(saveId, from, to) : api.move(saveId, from, to));
      setSelected(to);
    } catch (e) {
      setError(errorMessage(e));
    }
    refresh();
  };

  if (!saveId || !info.data) {
    return (
      <div className="app">
        <header className="topbar">
          <span className="brand">Poke Manager</span>
          <span className="spacer" />
          <span className="muted small">Editor de partidas para Azahar · PKHeX.Core</span>
        </header>
        <main>
          <GameList status={status.data} games={games.data} loading={games.isLoading} onOpen={(id) => void open(id)}
            error={error ?? (games.error ? errorMessage(games.error) : null)} />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">Poke Manager</span>
        <button type="button" className="game-chip" onClick={close} title="Cambiar de partida">
          {info.data.gameName} · {info.data.trainerName} ▾
        </button>
        <nav className="views">
          {VIEWS.filter((v) => v.id !== "inventory" || info.data.hasInventory).map((v) => (
            <button key={v.id} type="button" className={view === v.id ? "active" : ""} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <span className={dirty ? "save-state dirty" : "save-state"}>{dirty ? "● Cambios sin guardar" : "Sin cambios pendientes"}</span>
        <button type="button" disabled={busy} onClick={() => void revert()}>{dirty ? "Descartar" : "Recargar"}</button>
        <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void save(false)} title="Hace un backup y escribe los cambios en el archivo de la partida">
          Guardar partida
        </button>
      </header>

      {status.data?.azaharRunning && (
        <div className="banner banner-warn">Azahar está abierto. Ciérralo antes de guardar: si el juego guarda después, sobrescribirá tus cambios.</div>
      )}
      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>
          {canForce && <button type="button" onClick={() => void save(true)}>Guardar de todos modos</button>}
          <button type="button" className="link-button" onClick={clearMessages}>Cerrar</button>
        </div>
      )}
      {notice && (
        <div className="banner banner-ok">
          <span>{notice}</span>
          <button type="button" className="link-button" onClick={() => setNotice(null)}>Cerrar</button>
        </div>
      )}
      {!info.data.checksumsValid && !dirty && (
        <div className="banner banner-warn">Las sumas de verificación de esta partida no son válidas. Se corregirán al guardar.</div>
      )}

      <main>
        {view === "boxes" && (
          <div className="boxes-layout">
            <BoxView saveId={saveId} info={info.data} box={box} onBoxChange={setBox} selected={selected} onSelect={setSelected} onTransfer={(from, to, copy) => void transfer(from, to, copy)} />
            {selected && meta.data ? (
              <PokemonEditor key={`${selected.kind}-${selected.box}-${selected.slot}`} saveId={saveId} meta={meta.data} loc={selected} onChanged={refresh} />
            ) : (
              <section className="panel editor placeholder">
                <p>{meta.isLoading ? "Cargando datos del juego…" : "Selecciona un Pokémon o un hueco vacío para editarlo."}</p>
                <ErrorBanner message={meta.error ? errorMessage(meta.error) : null} />
              </section>
            )}
          </div>
        )}
        {view === "battle" && (meta.data
          ? <BattleView saveId={saveId} meta={meta.data} />
          : <section className="panel placeholder"><p>{meta.isLoading ? "Cargando datos del juego…" : "No se pudieron cargar los datos del juego."}</p></section>)}
        {view === "trainer" && <TrainerView saveId={saveId} onChanged={refresh} />}
        {view === "inventory" && <InventoryView saveId={saveId} onChanged={refresh} />}
        {view === "backups" && <BackupsView gameId={saveId} onRestored={close} />}
      </main>
    </div>
  );
}
