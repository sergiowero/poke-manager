import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { GameDto, ItemSlot, Pouch, Status, Trainer, TrainerEdit } from "../types";
import { ErrorBanner, HelpLink, ItemSprite, Picker, type PickerOption } from "./common";

const numberOr = (text: string, fallback: number) => {
  const value = Number.parseInt(text, 10);
  return Number.isNaN(value) ? fallback : value;
};

// ----- Game list ------------------------------------------------------------------------------

export function GameList({ status, games, loading, onOpen, error }: {
  status: Status | undefined;
  games: GameDto[] | undefined;
  loading: boolean;
  onOpen: (gameId: string) => void;
  error: string | null;
}) {
  return (
    <div className="page narrow">
      <h1>Tus partidas</h1>
      <ErrorBanner message={error} />
      {status && !status.azaharFound && (
        <div className="banner banner-warn">
          No se encontró la carpeta de datos de Azahar. Arranca Poke Manager con <code>--azahar-user &lt;carpeta&gt;</code>.
        </div>
      )}
      {status?.azaharRunning && (
        <div className="banner banner-warn">
          Azahar está abierto. Puedes explorar y editar, pero ciérralo antes de guardar los cambios en la partida.
        </div>
      )}
      {loading && <p className="muted">Buscando partidas…</p>}
      {games && games.length === 0 && status?.azaharFound && (
        <p>No hay ninguna partida de Pokémon en la tarjeta SD de Azahar ({status.sdmcDir}).</p>
      )}
      <ul className="game-list">
        {games?.map(({ game, dirty, backups }) => (
          <li key={game.id} className={`panel game-card${game.valid ? "" : " invalid"}`}>
            <div>
              <h2>{game.gameName}</h2>
              {game.valid ? (
                <p>
                  Entrenador <strong>{game.trainerName}</strong> · {game.playTime} jugadas · Gen {game.generation}
                </p>
              ) : (
                <p className="problem">{game.problem}</p>
              )}
              <p className="muted small">
                Guardado el {new Date(game.lastModified).toLocaleString()} · {backups} backup{backups === 1 ? "" : "s"}
                {dirty && " · cambios sin guardar"}
              </p>
              <p className="muted small mono">{game.savePath}</p>
            </div>
            <button type="button" className="primary" disabled={!game.valid} onClick={() => onOpen(game.id)}>
              Abrir
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ----- Trainer --------------------------------------------------------------------------------

export function TrainerView({ saveId, onChanged }: { saveId: string; onChanged: () => void }) {
  const trainer = useQuery({ queryKey: ["trainer", saveId], queryFn: () => api.trainer(saveId) });
  const [draft, setDraft] = useState<TrainerEdit>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setDraft({}), [trainer.data]);

  if (!trainer.data) return <div className="page narrow"><p className="muted">Cargando…</p></div>;
  const t: Trainer = trainer.data;
  const dirty = Object.keys(draft).length > 0;
  const patch = (changes: TrainerEdit) => {
    setSaved(false);
    setDraft((d) => ({ ...d, ...changes }));
  };

  const apply = async () => {
    setError(null);
    try {
      await api.updateTrainer(saveId, draft);
      await trainer.refetch();
      onChanged();
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="page narrow">
      <h1>Entrenador</h1>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <section className="panel form-grid">
        <label className="field">
          <span>Nombre</span>
          <input value={draft.name ?? t.name} maxLength={t.maxNameLength} onChange={(event) => patch({ name: event.target.value })} />
        </label>
        <label className="field">
          <span>Género</span>
          <select value={draft.gender ?? t.gender} onChange={(event) => patch({ gender: Number(event.target.value) })}>
            <option value={0}>Chico</option>
            <option value={1}>Chica</option>
          </select>
        </label>
        <label className="field">
          <span>ID de entrenador ({t.tidDigits} dígitos)</span>
          <input type="number" min={0} value={draft.tid ?? t.tid} onChange={(event) => patch({ tid: numberOr(event.target.value, t.tid) })} />
        </label>
        <label className="field">
          <span>ID secreto</span>
          <input type="number" min={0} value={draft.sid ?? t.sid} onChange={(event) => patch({ sid: numberOr(event.target.value, t.sid) })} />
        </label>
        <label className="field">
          <span>Dinero (máx. {t.maxMoney.toLocaleString()})</span>
          <input type="number" min={0} max={t.maxMoney} value={draft.money ?? t.money} onChange={(event) => patch({ money: numberOr(event.target.value, t.money) })} />
        </label>
        <div className="field">
          <span>Tiempo jugado (h : min : s)</span>
          <div className="inline-inputs">
            <input type="number" min={0} max={999} aria-label="Horas" value={draft.playedHours ?? t.playedHours} onChange={(event) => patch({ playedHours: numberOr(event.target.value, t.playedHours) })} />
            <input type="number" min={0} max={59} aria-label="Minutos" value={draft.playedMinutes ?? t.playedMinutes} onChange={(event) => patch({ playedMinutes: numberOr(event.target.value, t.playedMinutes) })} />
            <input type="number" min={0} max={59} aria-label="Segundos" value={draft.playedSeconds ?? t.playedSeconds} onChange={(event) => patch({ playedSeconds: numberOr(event.target.value, t.playedSeconds) })} />
          </div>
        </div>
        <p className="muted wide">Idioma de la partida: {t.languageName || t.language}</p>
        <p className="hint wide">
          Cambiar el nombre o los ID no actualiza a los Pokémon que ya tienes: seguirán con el entrenador original anterior.
        </p>
      </section>
      <div className="editor-actions">
        <button type="button" className="primary" disabled={!dirty} onClick={() => void apply()}>Aplicar cambios</button>
        <button type="button" disabled={!dirty} onClick={() => setDraft({})}>Deshacer</button>
        {saved && <span className="muted">Aplicado. Pulsa “Guardar partida” para escribirlo en el archivo.</span>}
      </div>
    </div>
  );
}

// ----- Inventory ------------------------------------------------------------------------------

export function InventoryView({ saveId, onChanged }: { saveId: string; onChanged: () => void }) {
  const inventory = useQuery({ queryKey: ["inventory", saveId], queryFn: () => api.inventory(saveId) });
  const [active, setActive] = useState<string | null>(null);

  if (!inventory.data) return <div className="page"><p className="muted">Cargando…</p></div>;
  if (inventory.data.length === 0) return <div className="page"><p>Esta partida no tiene mochila editable.</p></div>;
  const pouch = inventory.data.find((p) => p.type === active) ?? inventory.data[0];

  return (
    <div className="page">
      <h1>Mochila</h1>
      <nav className="tabs">
        {inventory.data.map((p) => (
          <button key={p.type} type="button" className={p.type === pouch.type ? "active" : ""} onClick={() => setActive(p.type)}>
            {p.name} <span className="count">{p.items.length}</span>
          </button>
        ))}
      </nav>
      <PouchEditor
        key={pouch.type}
        saveId={saveId}
        pouch={pouch}
        onSaved={() => {
          void inventory.refetch();
          onChanged();
        }}
      />
    </div>
  );
}

function PouchEditor({ saveId, pouch, onSaved }: { saveId: string; pouch: Pouch; onSaved: () => void }) {
  const [items, setItems] = useState<ItemSlot[]>(pouch.items);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(pouch.items);
    setDirty(false);
  }, [pouch]);

  const available = useMemo<PickerOption[]>(() => {
    const used = new Set(items.map((i) => i.item));
    return pouch.legalItems
      .filter((i) => !used.has(i.id))
      .map((i) => ({ id: i.id, name: i.name, icon: <ItemSprite spriteKey={i.spriteKey} label={i.name} size={28} />, helpUrl: i.helpUrl }));
  }, [pouch.legalItems, items]);

  const change = (next: ItemSlot[]) => {
    setItems(next);
    setDirty(true);
  };

  const add = (id: number) => {
    const option = pouch.legalItems.find((i) => i.id === id);
    if (!option) return;
    change([...items, { item: id, name: option.name, spriteKey: option.spriteKey, count: 1, maxCount: option.maxCount, helpUrl: option.helpUrl }]);
  };

  const save = async () => {
    setError(null);
    try {
      await api.setPouch(saveId, pouch.type, items.map((i) => ({ item: i.item, count: i.count })));
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const full = items.length >= pouch.capacity;

  return (
    <section className="panel">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <div className="pouch-toolbar">
        <div className="pouch-add">
          <Picker options={available} value={null} placeholder={full ? "Bolsillo lleno" : "Añadir objeto…"} disabled={full || available.length === 0} ariaLabel="Añadir objeto" onChange={add} />
        </div>
        <span className="muted">{items.length} / {pouch.capacity} objetos distintos</span>
        <span className="spacer" />
        <button type="button" onClick={() => change(items.map((i) => ({ ...i, count: i.maxCount })))} disabled={items.length === 0}>Todo al máximo</button>
        <button type="button" disabled={!dirty} onClick={() => { setItems(pouch.items); setDirty(false); }}>Deshacer</button>
        <button type="button" className="primary" disabled={!dirty} onClick={() => void save()}>Aplicar cambios</button>
      </div>
      {items.length === 0 ? (
        <p className="muted">Este bolsillo está vacío.</p>
      ) : (
        <table className="item-table">
          <thead>
            <tr><th>Objeto</th><th>Cantidad</th><th /><th /></tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={item.item}>
                <td className="item-name">
                  <ItemSprite spriteKey={item.spriteKey} label={item.name} size={32} />
                  {item.name}
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    max={item.maxCount}
                    value={item.count}
                    aria-label={`Cantidad de ${item.name}`}
                    onChange={(event) =>
                      change(items.map((it, i) => (i === index ? { ...it, count: Math.max(1, Math.min(it.maxCount, numberOr(event.target.value, 1))) } : it)))
                    }
                  />
                  <span className="muted small"> / {item.maxCount}</span>
                </td>
                <td><HelpLink url={item.helpUrl} label="Ayuda" title={`Ver ${item.name} en Dittobase`} /></td>
                <td>
                  <button type="button" className="link-button danger-text" onClick={() => change(items.filter((_, i) => i !== index))}>Quitar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ----- Backups --------------------------------------------------------------------------------

const REASONS: Record<string, string> = {
  manual: "Manual",
  "before-write": "Automático (antes de guardar)",
  "before-restore": "Automático (antes de restaurar)",
  "before-trade": "Automático (antes de intercambio)",
};

export function BackupsView({ gameId, onRestored }: { gameId: string; onRestored: () => void }) {
  const client = useQueryClient();
  const backups = useQuery({ queryKey: ["backups", gameId], queryFn: () => api.backups(gameId) });
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setError(null);
    setNotice(null);
    try {
      await action();
      await backups.refetch();
      void client.invalidateQueries({ queryKey: ["games"] });
      if (done) setNotice(done);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };

  const restore = async (id: string) => {
    if (!window.confirm("¿Restaurar este backup? La partida actual se guardará antes como otro backup. Los cambios sin guardar del editor se perderán.")) return;
    if (await run(() => api.restoreBackup(id, false), "Backup restaurado. El estado anterior quedó guardado como un backup automático.")) onRestored();
  };

  return (
    <div className="page">
      <h1>Backups</h1>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {notice && <div className="banner banner-ok">{notice}</div>}
      <section className="panel pouch-toolbar">
        <input className="grow" placeholder="Etiqueta (opcional), p. ej. antes de la Liga" value={label} onChange={(event) => setLabel(event.target.value)} />
        <button
          type="button"
          className="primary"
          onClick={() => void run(() => api.createBackup(gameId, label), "Backup creado a partir del archivo en disco.").then((ok) => ok && setLabel(""))}
        >
          Crear backup ahora
        </button>
      </section>
      <p className="hint">Los backups copian el archivo de la partida tal como está en disco, sin los cambios del editor que aún no hayas guardado.</p>
      {backups.data?.length === 0 && <p className="muted">Todavía no hay backups de esta partida.</p>}
      {backups.data && backups.data.length > 0 && (
        <table className="item-table">
          <thead>
            <tr><th>Fecha</th><th>Tipo</th><th>Entrenador</th><th>Tiempo</th><th>Etiqueta</th><th /></tr>
          </thead>
          <tbody>
            {backups.data.map((b) => (
              <tr key={b.id}>
                <td>{new Date(b.createdUtc).toLocaleString()}</td>
                <td>{REASONS[b.reason] ?? b.reason}</td>
                <td>{b.trainerName || "—"}</td>
                <td>{b.playTime || "—"}</td>
                <td>{b.label ?? ""}</td>
                <td className="row-actions">
                  <button type="button" onClick={() => void restore(b.id)}>Restaurar</button>
                  <button
                    type="button"
                    className="link-button danger-text"
                    onClick={() => {
                      if (window.confirm("¿Borrar este backup? No se puede deshacer.")) void run(() => api.deleteBackup(b.id));
                    }}
                  >
                    Borrar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
