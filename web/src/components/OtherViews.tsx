import { useMemo, useReducer, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { BackupReason, GameDto, ItemSlot, Pouch, Status, Trainer, TrainerEdit } from "../types";
import { useI18n, useT } from "../I18nProvider";
import type { MessageKey } from "../i18n";
import { errorNotice, type Notice } from "../message";
import { importLabel, messagesReducer, noMessages, runBackup } from "../flows";
import { filterSlots, headerState, pruneSelection, relabelSlots, removeSelected, toggleAll, toggleSelected, type Selection } from "../pouch";
import { Icon, type IconName } from "./Icon";
import { ErrorBanner, HelpLink, NoticeBanner, ItemSprite, Picker, descriptionTitle, type PickerOption } from "./common";

/** A page title with its icon. */
const PageTitle = ({ icon, children }: { icon: IconName; children: string }) => (
  <div className="page-intro">
    <span className="page-icon"><Icon name={icon} size={22} /></span>
    <h1>{children}</h1>
  </div>
);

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
  const { t, rich, locale } = useI18n();
  return (
    <div className="page narrow">
      <PageTitle icon="gamepad">{t("games.title")}</PageTitle>
      <ErrorBanner message={error} />
      {status && !status.azaharFound && !status.melonDsFound && (
        <div className="banner banner-warn">
          <Icon name="alert" size={18} />
          <span>{rich("games.noEmulator", {
            azahar: <code>--azahar-user &lt;dir&gt;</code>,
            melonds: <code>--melonds-config &lt;dir&gt;</code>,
            saves: <code>--melonds-saves &lt;dir&gt;</code>,
          })}</span>
        </div>
      )}
      {status?.azaharRunning && (
        <div className="banner banner-warn">
          <Icon name="alert" size={18} />
          <span>{t("games.azaharRunning")}</span>
        </div>
      )}
      {status?.melonDsRunning && (
        <div className="banner banner-warn">
          <Icon name="alert" size={18} />
          <span>{t("games.melonDsRunning")}</span>
        </div>
      )}
      {loading && <p className="muted">{t("games.searching")}</p>}
      {games && games.length === 0 && status?.azaharFound && (
        <p>{t("games.none", { dir: status.sdmcDir ?? "" })}</p>
      )}
      {games && games.length === 0 && status?.melonDsFound && (
        <p>{t("games.noneMelonDs", { dirs: status.melonDsSaveDirs.join(", ") || "—" })}</p>
      )}
      <ul className="game-list">
        {games?.map(({ game, dirty, backups }) => (
          <li key={game.id} className={`panel game-card version-${game.version}${game.valid ? "" : " invalid"}`}>
            <span className="game-avatar"><Icon name={game.valid ? "gamepad" : "alert"} size={24} /></span>
            <div>
              <h2>{game.gameName}</h2>
              {game.valid ? (
                <p>
                  {t("games.trainer", { name: game.trainerName, time: game.playTime, gen: game.generation })}
                </p>
              ) : (
                <p className="problem">{game.problem}</p>
              )}
              <p className="muted small">
                {t("games.saved", { date: new Date(game.lastModified).toLocaleString(locale), backups: t(backups === 1 ? "games.backups.one" : "games.backups.other", { count: backups }) })}
                {dirty && t("games.unsavedChanges")}
              </p>
              <p className="muted small">{t("games.emulator", { name: game.emulator === "melonds" ? "melonDS" : "Azahar" })}</p>
              <p className="muted small mono">{game.savePath}</p>
            </div>
            <button type="button" className="primary" disabled={!game.valid} onClick={() => onOpen(game.id)}>
              <Icon name="play" size={14} />
              {t("games.open")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ----- Trainer --------------------------------------------------------------------------------

/** The draft belongs to one open save: App mounts this with `key={saveId}`, so only a new save drops it. */
export function TrainerView({ saveId, onChanged }: { saveId: string; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const trainer = useQuery({ queryKey: ["trainer", saveId], queryFn: () => api.trainer(saveId) });
  const [draft, setDraft] = useState<TrainerEdit>({});
  const [error, setError] = useState<Notice | null>(null);
  const [saved, setSaved] = useState(false);

  if (!trainer.data) return <div className="page narrow"><p className="muted">{t("common.loading")}</p></div>;
  const tr: Trainer = trainer.data;
  const dirty = Object.keys(draft).length > 0;
  const patch = (changes: TrainerEdit) => {
    setSaved(false);
    setDraft((d) => ({ ...d, ...changes }));
  };

  const apply = async () => {
    setError(null);
    try {
      await api.updateTrainer(saveId, draft);
      setDraft({});
      await trainer.refetch();
      onChanged();
      setSaved(true);
    } catch (e) {
      setError(errorNotice(e));
    }
  };

  return (
    <div className="page narrow">
      <PageTitle icon="user">{t("trainer.title")}</PageTitle>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <section className="panel form-grid">
        <label className="field">
          <span>{t("trainer.name")}</span>
          <input value={draft.name ?? tr.name} maxLength={tr.maxNameLength} onChange={(event) => patch({ name: event.target.value })} />
        </label>
        <label className="field">
          <span>{t("trainer.gender")}</span>
          <select value={draft.gender ?? tr.gender} onChange={(event) => patch({ gender: Number(event.target.value) })}>
            <option value={0}>{t("origin.boy")}</option>
            <option value={1}>{t("origin.girl")}</option>
          </select>
        </label>
        <label className="field">
          <span>{t("trainer.tid", { digits: tr.tidDigits })}</span>
          <input type="number" min={0} value={draft.tid ?? tr.tid} onChange={(event) => patch({ tid: numberOr(event.target.value, tr.tid) })} />
        </label>
        <label className="field">
          <span>{t("trainer.sid")}</span>
          <input type="number" min={0} value={draft.sid ?? tr.sid} onChange={(event) => patch({ sid: numberOr(event.target.value, tr.sid) })} />
        </label>
        <label className="field">
          <span>{t("trainer.money", { max: tr.maxMoney.toLocaleString(locale) })}</span>
          <input type="number" min={0} max={tr.maxMoney} value={draft.money ?? tr.money} onChange={(event) => patch({ money: numberOr(event.target.value, tr.money) })} />
        </label>
        <div className="field">
          <span>{t("trainer.playTime")}</span>
          <div className="inline-inputs">
            <input type="number" min={0} max={999} aria-label={t("trainer.hours")} value={draft.playedHours ?? tr.playedHours} onChange={(event) => patch({ playedHours: numberOr(event.target.value, tr.playedHours) })} />
            <input type="number" min={0} max={59} aria-label={t("trainer.minutes")} value={draft.playedMinutes ?? tr.playedMinutes} onChange={(event) => patch({ playedMinutes: numberOr(event.target.value, tr.playedMinutes) })} />
            <input type="number" min={0} max={59} aria-label={t("trainer.seconds")} value={draft.playedSeconds ?? tr.playedSeconds} onChange={(event) => patch({ playedSeconds: numberOr(event.target.value, tr.playedSeconds) })} />
          </div>
        </div>
        <p className="muted wide">{t("trainer.gameLanguage", { name: tr.languageName || tr.language })}</p>
        <p className="hint wide">{t("trainer.hint")}</p>
      </section>
      <div className="editor-actions">
        <button type="button" className="primary" disabled={!dirty} onClick={() => void apply()}><Icon name="check" />{t("common.apply")}</button>
        <button type="button" disabled={!dirty} onClick={() => setDraft({})}><Icon name="undo" />{t("common.undo")}</button>
        {saved && <span className="legal-pill ok"><Icon name="checkCircle" size={12} />{t("trainer.applied")}</span>}
      </div>
    </div>
  );
}

// ----- Inventory ------------------------------------------------------------------------------

export function InventoryView({ saveId, onChanged }: { saveId: string; onChanged: () => void }) {
  const t = useT();
  const inventory = useQuery({ queryKey: ["inventory", saveId], queryFn: () => api.inventory(saveId) });
  const [active, setActive] = useState<string | null>(null);

  if (!inventory.data) return <div className="page"><p className="muted">{t("common.loading")}</p></div>;
  if (inventory.data.length === 0) return <div className="page"><p>{t("inventory.none")}</p></div>;
  const pouch = inventory.data.find((p) => p.type === active) ?? inventory.data[0];

  return (
    <div className="page">
      <PageTitle icon="backpack">{t("inventory.title")}</PageTitle>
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
        onSaved={async () => {
          await inventory.refetch();
          onChanged();
        }}
      />
    </div>
  );
}

export function PouchEditor({ saveId, pouch, onSaved }: { saveId: string; pouch: Pouch; onSaved: () => Promise<void> }) {
  const t = useT();
  // Pending edits live apart from the server data, so a refetch (e.g. a language switch) never discards them.
  const [edited, setEdited] = useState<ItemSlot[] | null>(null);
  const [error, setError] = useState<Notice | null>(null);
  const dirty = edited !== null;
  const items = useMemo(() => relabelSlots(edited ?? pouch.items, pouch.legalItems), [edited, pouch.items, pouch.legalItems]);
  // The filter only narrows what is shown; edits, the counter and Apply always work on the whole pouch.
  const [filter, setFilter] = useState("");
  const visible = useMemo(() => filterSlots(items, filter), [items, filter]);
  // Ticked rows are only meaningful for the rows on screen, so the selection is always read pruned to them.
  const [ticked, setTicked] = useState<Selection>(new Set());
  const selected = useMemo(() => pruneSelection(ticked, visible), [ticked, visible]);
  const header = headerState(selected, visible);
  const clearSelection = () => setTicked(new Set());

  const available = useMemo<PickerOption[]>(() => {
    const used = new Set(items.map((i) => i.item));
    return pouch.legalItems
      .filter((i) => !used.has(i.id))
      .map((i) => ({ id: i.id, name: i.name, icon: <ItemSprite spriteKey={i.spriteKey} label={i.name} size={28} />, helpUrl: i.helpUrl, description: i.description }));
  }, [pouch.legalItems, items]);

  const change = (next: ItemSlot[]) => {
    setEdited(next);
  };

  const add = (id: number) => {
    const option = pouch.legalItems.find((i) => i.id === id);
    if (!option) return;
    change([...items, { item: id, name: option.name, spriteKey: option.spriteKey, count: 1, maxCount: option.maxCount, helpUrl: option.helpUrl, description: option.description }]);
  };

  const save = async () => {
    setError(null);
    try {
      await api.setPouch(saveId, pouch.type, items.map((i) => ({ item: i.item, count: i.count })));
      await onSaved();
      setEdited(null);
      clearSelection();
    } catch (e) {
      setError(errorNotice(e));
    }
  };

  const full = items.length >= pouch.capacity;

  return (
    <section className="panel">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <div className="pouch-toolbar">
        <div className="pouch-add">
          <Picker options={available} value={null} placeholder={full ? t("inventory.full") : t("inventory.add")} disabled={full || available.length === 0} ariaLabel={t("inventory.addLabel")} onChange={add} />
        </div>
        <span className="muted">{t("inventory.count", { count: items.length, capacity: pouch.capacity })}</span>
        <input
          type="search"
          className="pouch-filter"
          placeholder={t("inventory.filter")}
          aria-label={t("inventory.filterLabel")}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
        <span className="spacer" />
        <button type="button" onClick={() => change(items.map((i) => ({ ...i, count: i.maxCount })))} disabled={items.length === 0}><Icon name="chevronsUp" />{t("inventory.maxAll")}</button>
        <button type="button" disabled={selected.size === 0} onClick={() => { change(removeSelected(items, selected)); clearSelection(); }}><Icon name="trash" />{t("inventory.removeSelected", { count: selected.size })}</button>
        <button type="button" disabled={!dirty} onClick={() => { setEdited(null); clearSelection(); }}><Icon name="undo" />{t("common.undo")}</button>
        <button type="button" className="primary" disabled={!dirty} onClick={() => void save()}><Icon name="check" />{t("common.apply")}</button>
      </div>
      {items.length === 0 ? (
        <p className="muted">{t("inventory.empty")}</p>
      ) : visible.length === 0 ? (
        <p className="muted">{t("inventory.noResults")}</p>
      ) : (
        <table className="item-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={header === "all"}
                  ref={(box) => { if (box) box.indeterminate = header === "some"; }}
                  aria-label={t("inventory.selectAll")}
                  onChange={() => setTicked(toggleAll(selected, visible))}
                />
              </th>
              <th>{t("inventory.item")}</th><th>{t("inventory.quantity")}</th><th /><th /></tr>
          </thead>
          <tbody>
            {visible.map((item) => (
              <tr key={item.item}>
                <td>
                  <input
                    type="checkbox"
                    checked={selected.has(item.item)}
                    aria-label={t("inventory.selectRow", { name: item.name })}
                    onChange={() => setTicked(toggleSelected(selected, item.item))}
                  />
                </td>
                <td className="item-name">
                  <ItemSprite spriteKey={item.spriteKey} label={item.name} size={32} />
                  <span title={descriptionTitle(item.description)}>{item.name}</span>
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    max={item.maxCount}
                    value={item.count}
                    aria-label={t("inventory.quantityOf", { name: item.name })}
                    onChange={(event) =>
                      change(items.map((it) => (it.item === item.item ? { ...it, count: Math.max(1, Math.min(it.maxCount, numberOr(event.target.value, 1))) } : it)))
                    }
                  />
                  <span className="muted small"> / {item.maxCount}</span>
                </td>
                <td><HelpLink url={item.helpUrl} label={t("common.help")} title={t("common.dittobaseItem", { name: item.name })} description={item.description} /></td>
                <td>
                  <button type="button" className="link-button danger-text" onClick={() => { const rest = items.filter((it) => it.item !== item.item); change(rest); setTicked(pruneSelection(selected, rest)); }}><Icon name="x" size={14} />{t("inventory.remove")}</button>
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

const REASON_KEYS: Record<BackupReason, MessageKey> = {
  manual: "backups.reason.manual",
  imported: "backups.reason.imported",
  "before-write": "backups.reason.before-write",
  "before-restore": "backups.reason.before-restore",
  "before-trade": "backups.reason.before-trade",
};

export function BackupsView({ gameId, onRestored, start = {} }: {
  gameId: string;
  onRestored: () => void;
  /** Messages already showing; only tests set it. */
  start?: { error?: Notice | null; notice?: Notice | null };
}) {
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const backups = useQuery({ queryKey: ["backups", gameId], queryFn: () => api.backups(gameId) });
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [importName, setImportName] = useState("");
  // The file input cannot be emptied from React, so a new key gives a fresh, empty one after an import.
  const [fileInputKey, setFileInputKey] = useState(0);
  // A ref as well as state: a second click can land before React re-renders the disabled button.
  const importing = useRef(false);
  const [importBusy, setImportBusy] = useState(false);
  const [{ error, notice }, messages] = useReducer(messagesReducer, {
    ...noMessages, error: start.error ?? null, notice: start.notice ?? null,
  });

  const run = async (action: () => Promise<unknown>, done?: MessageKey) => {
    const outcome = await runBackup(async () => {
      await action();
      await backups.refetch();
      void client.invalidateQueries({ queryKey: ["games"] });
    }, done, messages);
    return outcome.ok;
  };

  const restore = async (id: string) => {
    if (!window.confirm(t("backups.confirmRestore"))) return;
    if (await run(() => api.restoreBackup(id, false), "backups.restored")) onRestored();
  };

  const importChosen = async () => {
    if (!file || importing.current) return;
    importing.current = true;
    setImportBusy(true);
    try {
      if (await run(() => api.importBackup(gameId, importLabel(importName, file.name), file), "backups.imported")) {
        setFile(null);
        setImportName("");
        setFileInputKey((key) => key + 1);
      }
    } finally {
      importing.current = false;
      setImportBusy(false);
    }
  };

  return (
    <div className="page">
      <PageTitle icon="archive">{t("backups.title")}</PageTitle>
      <ErrorBanner message={error} onDismiss={() => messages({ type: "dismissError" })} />
      <NoticeBanner kind="ok" message={notice} />
      <section className="panel pouch-toolbar">
        <input className="grow" placeholder={t("backups.labelPlaceholder")} value={label} onChange={(event) => setLabel(event.target.value)} />
        <button
          type="button"
          className="primary"
          onClick={() => void run(() => api.createBackup(gameId, label), "backups.created").then((ok) => ok && setLabel(""))}
        >
          <Icon name="plus" />
          {t("backups.createNow")}
        </button>
      </section>
      <p className="hint">{t("backups.hint")}</p>
      <section className="panel pouch-toolbar">
        <input
          key={fileInputKey}
          className="grow file-input"
          type="file"
          accept=".zip,application/zip"
          aria-label={t("backups.importFile")}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <input
          className="grow"
          placeholder={t("backups.importNamePlaceholder")}
          aria-label={t("backups.importName")}
          value={importName}
          onChange={(event) => setImportName(event.target.value)}
        />
        <button type="button" disabled={!file || importBusy} onClick={() => void importChosen()}><Icon name="upload" />{t("backups.import")}</button>
      </section>
      {importBusy && <p className="hint" role="status">{t("backups.importing")}</p>}
      <p className="hint">{t("backups.importHint")}</p>
      {backups.data?.length === 0 && <p className="muted">{t("backups.none")}</p>}
      {backups.data && backups.data.length > 0 && (
        <div className="table-scroll">
        <table className="item-table">
          <thead>
            <tr><th>{t("backups.date")}</th><th>{t("backups.type")}</th><th>{t("backups.trainer")}</th><th>{t("backups.time")}</th><th>{t("backups.label")}</th><th /></tr>
          </thead>
          <tbody>
            {backups.data.map((b) => (
              <tr key={b.id}>
                <td>{new Date(b.createdUtc).toLocaleString(locale)}</td>
                <td><span className="reason-pill">{REASON_KEYS[b.reason] ? t(REASON_KEYS[b.reason]) : b.reason}</span></td>
                <td>{b.trainerName || "—"}</td>
                <td>{b.playTime || "—"}</td>
                <td>{b.label ?? ""}</td>
                <td className="row-actions">
                  <button type="button" onClick={() => void restore(b.id)}><Icon name="history" size={14} />{t("backups.restore")}</button>
                  <a className="button" href={api.exportBackupUrl(b.id)} download><Icon name="download" size={14} />{t("backups.export")}</a>
                  <button
                    type="button"
                    className="link-button danger-text"
                    onClick={() => {
                      if (window.confirm(t("backups.confirmDelete"))) void run(() => api.deleteBackup(b.id));
                    }}
                  >
                    <Icon name="trash" size={14} />
                    {t("backups.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}
