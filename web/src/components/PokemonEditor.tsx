import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api";
import type { Meta, PokemonDetail, PokemonEdit, SlotRef } from "../types";
import { ErrorBanner, GenderIcon, HelpLink, ItemSprite, Picker, PokemonSprite, TypeBadge, type PickerOption } from "./common";

type Tab = "main" | "stats" | "moves" | "origin" | "legality";

const TABS: { id: Tab; label: string }[] = [
  { id: "main", label: "Principal" },
  { id: "stats", label: "Estadísticas" },
  { id: "moves", label: "Movimientos" },
  { id: "origin", label: "Origen" },
  { id: "legality", label: "Legalidad" },
];

interface Props {
  saveId: string;
  meta: Meta;
  loc: SlotRef;
  /** Called after anything in the save changed, so lists can refresh. */
  onChanged: () => void;
}

const slotLabel = (loc: SlotRef) => (loc.kind === "party" ? `Equipo · puesto ${loc.slot + 1}` : `Caja ${loc.box + 1} · hueco ${loc.slot + 1}`);

export function PokemonEditor({ saveId, meta, loc, onChanged }: Props) {
  const key = ["pokemon", saveId, loc.kind, loc.box, loc.slot];
  const detail = useQuery({ queryKey: key, queryFn: () => api.pokemon(saveId, loc) });

  const [draft, setDraft] = useState<PokemonEdit>({});
  const [tab, setTab] = useState<Tab>("main");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft({});
    setError(null);
  }, [loc.kind, loc.box, loc.slot, detail.data]);

  const speciesOptions = useMemo<PickerOption[]>(
    () => meta.species.map((s) => ({
      id: s.id,
      name: s.name,
      detail: `#${String(s.id).padStart(3, "0")}`,
      icon: <PokemonSprite spriteKey={s.spriteKey} label={s.name} size={40} />,
      helpUrl: s.helpUrl,
    })),
    [meta.species],
  );

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      await detail.refetch();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const importFile = (file: File | undefined) => {
    if (file) void run(() => api.importFile(saveId, loc, file));
    if (fileInput.current) fileInput.current.value = "";
  };

  const hiddenFileInput = (
    <input ref={fileInput} type="file" accept=".pk1,.pk2,.pk3,.pk4,.pk5,.pk6,.pk7,.pk8,.pk9,.pb7,.pb8,.pa8,.pa9" hidden onChange={(event) => importFile(event.target.files?.[0])} />
  );

  if (detail.isLoading) return <section className="panel editor"><p className="muted">Cargando…</p></section>;

  if (!detail.data) {
    return (
      <section className="panel editor">
        <header className="editor-header">
          <div>
            <h2>Hueco vacío</h2>
            <p className="muted">{slotLabel(loc)}</p>
          </div>
        </header>
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
        <p>Elige una especie para crear un Pokémon aquí, o importa un archivo .pk.</p>
        <label className="field">
          <span>Especie</span>
          <Picker options={speciesOptions} value={null} placeholder="Buscar Pokémon…" disabled={busy} ariaLabel="Especie"
            onChange={(species) => void run(() => api.update(saveId, loc, { species }))} />
        </label>
        <div className="editor-actions">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}>Importar .pk…</button>
          {hiddenFileInput}
        </div>
      </section>
    );
  }

  const pk = detail.data;
  const summary = pk.summary;
  const dirty = Object.keys(draft).length > 0;
  const patch = (changes: PokemonEdit) => setDraft((d) => ({ ...d, ...changes }));
  /** Species and form change what the other fields can be, so they are applied right away with any pending edits. */
  const applyNow = (changes: PokemonEdit) => run(() => api.update(saveId, loc, { ...draft, ...changes }));

  return (
    <section className="panel editor">
      <header className="editor-header">
        <PokemonSprite spriteKey={summary.spriteKey} label={summary.speciesName} size={96} />
        <div className="editor-title">
          <h2>
            {summary.speciesName} {summary.formName && <small>({summary.formName})</small>} <GenderIcon gender={summary.gender} />
            {summary.isShiny && <span className="shiny" title="Variocolor">★</span>}
          </h2>
          <p className="muted">
            #{String(summary.species).padStart(3, "0")} · Nv. {summary.level} · {slotLabel(loc)}
          </p>
          <p className="type-row">
            {pk.types.map((t) => <TypeBadge key={t.id} type={t.id} name={t.name} />)}
            <span className={`legal-pill ${pk.legality.valid ? "ok" : "bad"}`}>{pk.legality.valid ? "Legal" : "No legal"}</span>
          </p>
        </div>
        <HelpLink url={pk.helpUrl} label="Ayuda" title={`Ver ${summary.speciesName} en Dittobase`} />
      </header>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <div className="editor-body">
        {tab === "main" && <MainTab pk={pk} meta={meta} draft={draft} patch={patch} applyNow={applyNow} speciesOptions={speciesOptions} busy={busy} />}
        {tab === "stats" && <StatsTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "moves" && <MovesTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "origin" && <OriginTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "legality" && <LegalityTab saveId={saveId} loc={loc} pk={pk} />}
      </div>

      <footer className="editor-actions">
        <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void run(() => api.update(saveId, loc, draft))}>
          Aplicar cambios
        </button>
        <button type="button" disabled={!dirty || busy} onClick={() => setDraft({})}>Deshacer</button>
        <span className="spacer" />
        <a className="button" href={api.exportUrl(saveId, loc)} download>Exportar .pk</a>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>Importar…</button>
        {hiddenFileInput}
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`¿Borrar a ${summary.speciesName} de este hueco?`)) void run(() => api.remove(saveId, loc));
          }}
        >
          Borrar
        </button>
      </footer>
      {dirty && <p className="hint">Hay cambios sin aplicar en este Pokémon.</p>}
    </section>
  );
}

interface TabProps {
  pk: PokemonDetail;
  meta: Meta;
  draft: PokemonEdit;
  patch: (changes: PokemonEdit) => void;
}

const numberOr = (text: string, fallback: number) => {
  const value = Number.parseInt(text, 10);
  return Number.isNaN(value) ? fallback : value;
};

function MainTab({ pk, meta, draft, patch, applyNow, speciesOptions, busy }: TabProps & {
  applyNow: (changes: PokemonEdit) => void;
  speciesOptions: PickerOption[];
  busy: boolean;
}) {
  const summary = pk.summary;
  const itemOptions = useMemo<PickerOption[]>(
    () => meta.heldItems.map((i) => ({
      id: i.id,
      name: i.name,
      icon: i.id === 0 ? undefined : <ItemSprite spriteKey={i.spriteKey} label={i.name} size={28} />,
      helpUrl: i.helpUrl,
    })),
    [meta.heldItems],
  );
  const statNames = meta.statNames;
  const natureLabel = (n: Meta["natures"][number]) =>
    n.up < 0 ? `${n.name} (neutra)` : `${n.name} (+${statNames[n.up]}, −${statNames[n.down]})`;
  const gender = draft.gender ?? summary.gender;

  return (
    <div className="form-grid">
      <label className="field wide">
        <span>Especie</span>
        <Picker options={speciesOptions} value={summary.species} disabled={busy} ariaLabel="Especie" onChange={(species) => applyNow({ species })} />
      </label>

      {pk.options.forms.length > 1 && (
        <label className="field wide">
          <span>Forma</span>
          <select value={summary.form} disabled={busy} onChange={(event) => applyNow({ form: Number(event.target.value) })}>
            {pk.options.forms.map((f) => <option key={f.form} value={f.form}>{f.name}</option>)}
          </select>
        </label>
      )}

      <label className="field">
        <span>Mote</span>
        <input
          value={draft.nickname ?? summary.nickname}
          maxLength={meta.maxNicknameLength}
          onChange={(event) => patch({ nickname: event.target.value })}
          placeholder={summary.speciesName}
        />
      </label>

      <label className="field">
        <span>Nivel</span>
        <input type="number" min={1} max={100} value={draft.level ?? summary.level} onChange={(event) => patch({ level: numberOr(event.target.value, summary.level) })} />
      </label>

      <label className="field">
        <span>Naturaleza</span>
        <select value={draft.nature ?? pk.nature} onChange={(event) => patch({ nature: Number(event.target.value) })}>
          {meta.natures.map((n) => <option key={n.id} value={n.id}>{natureLabel(n)}</option>)}
        </select>
      </label>

      <label className="field">
        <span>Habilidad <HelpLink url={pk.abilityHelpUrl} label="?" title={`Ver ${pk.abilityName} en Dittobase`} /></span>
        <select value={draft.abilityIndex ?? pk.abilityIndex} onChange={(event) => patch({ abilityIndex: Number(event.target.value) })}>
          {pk.options.abilities.map((a) => (
            <option key={a.index} value={a.index}>{a.name}{a.hidden ? " (oculta)" : ""}</option>
          ))}
        </select>
      </label>

      <label className="field wide">
        <span>Objeto equipado <HelpLink url={pk.itemHelpUrl} label="?" title={`Ver ${summary.heldItemName} en Dittobase`} /></span>
        <Picker options={itemOptions} value={draft.heldItem ?? summary.heldItem} ariaLabel="Objeto equipado" onChange={(heldItem) => patch({ heldItem })} />
      </label>

      <div className="field">
        <span>Género</span>
        <div className="segmented">
          {pk.options.genders.map((g) => (
            <button key={g} type="button" className={gender === g ? "active" : ""} onClick={() => patch({ gender: g })}>
              {g === 0 ? "♂ Macho" : g === 1 ? "♀ Hembra" : "Sin género"}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>Amistad</span>
        <input type="number" min={0} max={255} value={draft.friendship ?? pk.friendship} onChange={(event) => patch({ friendship: numberOr(event.target.value, pk.friendship) })} />
      </label>

      <label className="check">
        <input type="checkbox" checked={draft.isShiny ?? summary.isShiny} onChange={(event) => patch({ isShiny: event.target.checked })} />
        Variocolor (shiny)
      </label>
      <label className="check">
        <input type="checkbox" checked={draft.isEgg ?? summary.isEgg} onChange={(event) => patch({ isEgg: event.target.checked })} />
        Es un huevo
      </label>
    </div>
  );
}

function StatsTab({ pk, meta, draft, patch }: TabProps) {
  const ivs = draft.ivs ?? pk.ivs;
  const evs = draft.evs ?? pk.evs;
  const evTotal = evs.reduce((sum, v) => sum + v, 0);
  const overTotal = evTotal > meta.maxEvTotal;
  const nature = meta.natures.find((n) => n.id === (draft.nature ?? pk.nature));

  const setAt = (values: number[], index: number, value: number, max: number) =>
    values.map((v, i) => (i === index ? Math.max(0, Math.min(max, value)) : v));

  return (
    <div>
      <table className="stats-table">
        <thead>
          <tr><th>Estadística</th><th>Base</th><th>IV</th><th>EV</th><th>Total</th></tr>
        </thead>
        <tbody>
          {meta.statNames.map((name, i) => (
            <tr key={name}>
              <th scope="row">
                {name}
                {nature?.up === i && <span className="stat-up" title="Subida por la naturaleza"> ▲</span>}
                {nature?.down === i && <span className="stat-down" title="Bajada por la naturaleza"> ▼</span>}
              </th>
              <td>
                <span className="base-bar"><span style={{ width: `${Math.min(100, (pk.baseStats[i] / 180) * 100)}%` }} /></span>
                {pk.baseStats[i]}
              </td>
              <td>
                <input type="number" min={0} max={meta.maxIv} value={ivs[i]} aria-label={`IV de ${name}`}
                  onChange={(event) => patch({ ivs: setAt(ivs, i, numberOr(event.target.value, 0), meta.maxIv) })} />
              </td>
              <td>
                <input type="number" min={0} max={meta.maxEv} step={4} value={evs[i]} aria-label={`EV de ${name}`}
                  onChange={(event) => patch({ evs: setAt(evs, i, numberOr(event.target.value, 0), meta.maxEv) })} />
              </td>
              <td className="stat-total">{pk.stats[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={overTotal ? "ev-total over" : "ev-total"}>
        EVs usados: {evTotal} / {meta.maxEvTotal}{overTotal && " — supera el máximo"}
      </p>
      <div className="editor-actions">
        <button type="button" onClick={() => patch({ ivs: ivs.map(() => meta.maxIv) })}>IVs al máximo</button>
        <button type="button" onClick={() => patch({ evs: evs.map(() => 0) })}>EVs a 0</button>
      </div>
      <p className="hint">La columna Total se recalcula al aplicar los cambios.</p>
    </div>
  );
}

function MovesTab({ pk, meta, draft, patch }: TabProps) {
  const moveOptions = useMemo<PickerOption[]>(
    () => meta.moves.map((m) => ({
      id: m.id,
      name: m.name,
      detail: m.id === 0 ? undefined : `${m.typeName} · ${m.pp} PP`,
      helpUrl: m.helpUrl,
    })),
    [meta.moves],
  );
  const byId = useMemo(() => new Map(meta.moves.map((m) => [m.id, m])), [meta.moves]);

  const moves = draft.moves ?? pk.moves.map((m) => m.move);
  const ppUps = draft.ppUps ?? pk.moves.map((m) => m.ppUps);
  const relearn = draft.relearnMoves ?? pk.relearnMoves.map((m) => m.move);
  const replace = (values: number[], index: number, value: number) => values.map((v, i) => (i === index ? value : v));

  return (
    <div>
      <h3>Movimientos</h3>
      <div className="move-list">
        {moves.map((move, i) => {
          const info = byId.get(move);
          return (
            <div className="move-row" key={i}>
              <Picker options={moveOptions} value={move} ariaLabel={`Movimiento ${i + 1}`} onChange={(id) => patch({ moves: replace(moves, i, id) })} />
              {info && move !== 0 ? <TypeBadge type={info.type} name={info.typeName} /> : <span />}
              <label className="pp-ups">
                Más PP
                <select value={ppUps[i]} disabled={move === 0} onChange={(event) => patch({ ppUps: replace(ppUps, i, Number(event.target.value)) })}>
                  {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <HelpLink url={info?.helpUrl} label="Ayuda" title={info ? `Ver ${info.name} en Dittobase` : undefined} />
            </div>
          );
        })}
      </div>

      {pk.summary.species > 0 && pk.relearnMoves.length > 0 && (
        <>
          <h3>Movimientos recordables</h3>
          <div className="move-list">
            {relearn.map((move, i) => (
              <div className="move-row" key={i}>
                <Picker options={moveOptions} value={move} ariaLabel={`Movimiento recordable ${i + 1}`} onChange={(id) => patch({ relearnMoves: replace(relearn, i, id) })} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function OriginTab({ pk, meta, draft, patch }: TabProps) {
  const ballOptions = useMemo<PickerOption[]>(
    () => meta.balls.map((b) => ({ id: b.id, name: b.name, icon: <ItemSprite spriteKey={b.spriteKey} label={b.name} size={28} /> })),
    [meta.balls],
  );
  const locationOptions = useMemo<PickerOption[]>(() => meta.locations.map((l) => ({ id: l.id, name: l.name })), [meta.locations]);
  const eggOptions = useMemo<PickerOption[]>(() => meta.eggLocations.map((l) => ({ id: l.id, name: l.name })), [meta.eggLocations]);

  return (
    <div className="form-grid">
      <label className="field">
        <span>Entrenador original</span>
        <input value={draft.otName ?? pk.otName} maxLength={meta.maxTrainerNameLength} onChange={(event) => patch({ otName: event.target.value })} />
      </label>
      <label className="field">
        <span>Género del entrenador</span>
        <select value={draft.otGender ?? pk.otGender} onChange={(event) => patch({ otGender: Number(event.target.value) })}>
          <option value={0}>Chico</option>
          <option value={1}>Chica</option>
        </select>
      </label>
      <label className="field">
        <span>ID de entrenador</span>
        <input type="number" min={0} value={draft.tid ?? pk.tid} onChange={(event) => patch({ tid: numberOr(event.target.value, pk.tid) })} />
      </label>
      <label className="field">
        <span>ID secreto</span>
        <input type="number" min={0} value={draft.sid ?? pk.sid} onChange={(event) => patch({ sid: numberOr(event.target.value, pk.sid) })} />
      </label>
      <label className="field wide">
        <span>Poké Ball</span>
        <Picker options={ballOptions} value={draft.ball ?? pk.ball} ariaLabel="Poké Ball" onChange={(ball) => patch({ ball })} />
      </label>
      <label className="field wide">
        <span>Lugar de encuentro</span>
        <Picker options={locationOptions} value={draft.metLocation ?? pk.metLocation} placeholder={pk.metLocationName || "Elegir…"} ariaLabel="Lugar de encuentro" onChange={(metLocation) => patch({ metLocation })} />
      </label>
      <label className="field">
        <span>Nivel de encuentro</span>
        <input type="number" min={0} max={100} value={draft.metLevel ?? pk.metLevel} onChange={(event) => patch({ metLevel: numberOr(event.target.value, pk.metLevel) })} />
      </label>
      <label className="field">
        <span>Fecha de encuentro</span>
        <input type="date" value={draft.metDate ?? pk.metDate ?? ""} onChange={(event) => event.target.value && patch({ metDate: event.target.value })} />
      </label>
      <label className="field wide">
        <span>Lugar del huevo</span>
        <Picker options={eggOptions} value={draft.eggLocation ?? pk.eggLocation} placeholder="Ninguno" ariaLabel="Lugar del huevo" onChange={(eggLocation) => patch({ eggLocation })} />
      </label>
      <label className="field">
        <span>Juego de origen</span>
        <select value={draft.version ?? pk.version} onChange={(event) => patch({ version: Number(event.target.value) })}>
          {!meta.versions.some((v) => v.id === pk.version) && <option value={pk.version}>{pk.versionName}</option>}
          {meta.versions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Idioma</span>
        <select value={draft.language ?? pk.language} onChange={(event) => patch({ language: Number(event.target.value) })}>
          {meta.languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={draft.fateful ?? pk.fateful} onChange={(event) => patch({ fateful: event.target.checked })} />
        Encuentro fatídico (evento)
      </label>
      <p className="muted wide mono">PID {pk.pid} · Constante de cifrado {pk.encryptionConstant} · Exp. {pk.exp}</p>
    </div>
  );
}

function LegalityTab({ saveId, loc, pk }: { saveId: string; loc: SlotRef; pk: PokemonDetail }) {
  const report = useQuery({
    queryKey: ["legality", saveId, loc.kind, loc.box, loc.slot, pk.pid, pk.summary.level, pk.summary.species],
    queryFn: () => api.legality(saveId, loc),
  });
  const data = report.data ?? pk.legality;
  return (
    <div>
      <p>
        <span className={`legal-pill ${data.valid ? "ok" : "bad"}`}>{data.valid ? "Legal" : "No legal"}</span>
        {data.encounter && <span className="muted"> Encuentro: {data.encounter}</span>}
      </p>
      <pre className="legality-report">{data.report}</pre>
      <p className="hint">
        El análisis lo hace PKHeX para el juego original. En hacks de ROM (encuentros o movimientos cambiados) puede marcar como no legal algo que el hack sí permite.
      </p>
    </div>
  );
}
