import { useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type { Meta, MoveOption, PokemonDetail, PokemonEdit, SlotRef } from "../types";
import { useT } from "../I18nProvider";
import { pokedexEntryUrl } from "../routes";
import { errorNotice, type Notice } from "../message";
import type { MessageKey, Params } from "../i18n";
import { REFERENCE_DEFENSES, DEFAULT_REFERENCE_DEFENSE, damageText, estimateDamage } from "../damage";
import { MAX_BAR, statTier } from "../statTier";
import { EvolutionFamily } from "./EvolutionFamily";
import { Learnset } from "./Learnset";
import { MoveSelector } from "./MoveSelector";
import { SectionBox } from "./BattleDetail";
import { Icon, type IconName } from "./Icon";
import { ErrorBanner, GenderIcon, HelpLink, ItemSprite, Picker, PokemonSprite, TypeBadge, descriptionTitle, haloClass, type PickerOption } from "./common";

export type Tab = "main" | "stats" | "moves" | "origin" | "legality";

const TABS: { id: Tab; label: MessageKey; icon: IconName }[] = [
  { id: "main", label: "editor.tab.main", icon: "info" },
  { id: "stats", label: "editor.tab.stats", icon: "chart" },
  { id: "moves", label: "editor.tab.moves", icon: "zap" },
  { id: "origin", label: "editor.tab.origin", icon: "mapPin" },
  { id: "legality", label: "editor.tab.legality", icon: "shield" },
];

interface Props {
  saveId: string;
  meta: Meta;
  loc: SlotRef;
  /** Active section. Owned by the parent so it outlives the editor's remount when another Pokémon is opened. */
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  /** Called after anything in the save changed, so lists can refresh. */
  onChanged: () => void;
  /** Opens the Pokédex entry of a species; when given, the header's sprite and name link to it. */
  onOpenPokedex?: (species: number) => void;
}

const slotLabel = (t: (key: MessageKey, params?: Params) => string, loc: SlotRef) =>
  loc.kind === "party" ? t("slot.party", { n: loc.slot + 1 }) : t("slot.box", { box: loc.box + 1, slot: loc.slot + 1 });

export function PokemonEditor({ saveId, meta, loc, tab, onTabChange, onChanged, onOpenPokedex }: Props) {
  const t = useT();
  const key = ["pokemon", saveId, loc.kind, loc.box, loc.slot];
  const detail = useQuery({ queryKey: key, queryFn: () => api.pokemon(saveId, loc) });

  const [draft, setDraft] = useState<PokemonEdit>({});
  const [error, setError] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const speciesOptions = useMemo<PickerOption[]>(
    () => meta.species.map((s) => ({
      id: s.id,
      name: s.name,
      detail: `#${String(s.id).padStart(3, "0")}`,
      icon: <PokemonSprite spriteKey={s.spriteKey} label={s.name} size={40} />,
      helpUrl: s.helpUrl,
      types: s.types.map((type) => type.id),
    })),
    [meta.species],
  );

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDraft({});
      onChanged();
      await detail.refetch();
    } catch (e) {
      setError(errorNotice(e));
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

  if (detail.isLoading) return <section className="panel editor"><p className="muted">{t("common.loading")}</p></section>;

  if (!detail.data) {
    return (
      <section className="panel editor">
        <header className="editor-header">
          <div>
            <h2>{t("editor.emptyTitle")}</h2>
            <p className="muted">{slotLabel(t, loc)}</p>
          </div>
        </header>
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
        <p>{t("editor.emptyHelp")}</p>
        <label className="field">
          <span>{t("editor.species")}</span>
          <Picker options={speciesOptions} typeFilter={meta.types} value={null} placeholder={t("editor.searchPokemon")} disabled={busy} ariaLabel={t("editor.species")}
            onChange={(species) => void run(() => api.update(saveId, loc, { species }))} />
        </label>
        <div className="editor-actions">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}><Icon name="upload" />{t("editor.importPk")}</button>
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
  const applyDraft = () => void run(() => api.update(saveId, loc, draft));
  const applyDisabled = !dirty || busy;
  const applyNow = (changes: PokemonEdit) => run(() => api.update(saveId, loc, { ...draft, ...changes }));

  return (
    <section className="panel editor">
      <header className={`editor-header ${haloClass(pk.types)}`.trim()}>
        <PokedexLink species={summary.species} name={summary.speciesName} saveId={saveId} enabled={!summary.isEgg} onOpen={onOpenPokedex}>
          <PokemonSprite spriteKey={summary.spriteKey} label={summary.speciesName} size={96} hd />
        </PokedexLink>
        <div className="editor-title">
          <h2>
            <PokedexLink species={summary.species} name={summary.speciesName} saveId={saveId} enabled={!summary.isEgg} onOpen={onOpenPokedex}>
              {summary.speciesName}
            </PokedexLink>{" "}{summary.formName && <small>({summary.formName})</small>} <GenderIcon gender={summary.gender} />
            {summary.isShiny && <span className="shiny" title={t("slot.shiny")}>★</span>}
          </h2>
          <p className="muted">
            #{String(summary.species).padStart(3, "0")} · {t("slot.level", { level: summary.level })} · {slotLabel(t, loc)}
          </p>
          <p className="type-row">
            {pk.types.map((t) => <TypeBadge key={t.id} type={t.id} name={t.name} />)}
            <span className={`legal-pill ${pk.legality.valid ? "ok" : "bad"}`}><Icon name={pk.legality.valid ? "shield" : "alertCircle"} size={12} />{pk.legality.valid ? t("editor.legal") : t("editor.illegal")}</span>
          </p>
        </div>
        <HelpLink url={pk.helpUrl} label={t("common.help")} title={t("common.dittobaseItem", { name: summary.speciesName })} />
      </header>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="editor-tabbar">
        <nav className="tabs" role="tablist">
          {TABS.map((tabItem) => (
            <button key={tabItem.id} type="button" role="tab" aria-selected={tab === tabItem.id} className={tab === tabItem.id ? "active" : ""} onClick={() => onTabChange(tabItem.id)}>
              <Icon name={tabItem.icon} size={15} />
              {t(tabItem.label)}
            </button>
          ))}
        </nav>
        <button type="button" className="primary apply-top" disabled={applyDisabled} onClick={applyDraft}><Icon name="check" />{t("common.apply")}</button>
      </div>

      <div className="editor-body">
        {tab === "main" && <MainTab pk={pk} meta={meta} draft={draft} patch={patch} applyNow={applyNow} speciesOptions={speciesOptions} busy={busy} />}
        {tab === "stats" && <StatsTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "moves" && <MovesTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "origin" && <OriginTab pk={pk} meta={meta} draft={draft} patch={patch} />}
        {tab === "legality" && <LegalityTab saveId={saveId} loc={loc} pk={pk} />}
      </div>

      <footer className="editor-actions">
        <button type="button" className="primary" disabled={applyDisabled} onClick={applyDraft}>
          <Icon name="check" />
          {t("common.apply")}
        </button>
        <button type="button" disabled={!dirty || busy} onClick={() => setDraft({})}><Icon name="undo" />{t("common.undo")}</button>
        <span className="spacer" />
        <a className="button" href={api.exportUrl(saveId, loc)} download><Icon name="download" />{t("editor.export")}</a>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}><Icon name="upload" />{t("editor.import")}</button>
        {hiddenFileInput}
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm(t("editor.confirmDelete", { name: summary.speciesName }))) void run(() => api.remove(saveId, loc));
          }}
        >
          <Icon name="trash" />
          {t("editor.delete")}
        </button>
      </footer>
      {dirty && <p className="hint">{t("editor.pendingHint")}</p>}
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

export function MainTab({ pk, meta, draft, patch, applyNow, speciesOptions, busy }: TabProps & {
  applyNow: (changes: PokemonEdit) => void;
  speciesOptions: PickerOption[];
  busy: boolean;
}) {
  const t = useT();
  const summary = pk.summary;
  const itemOptions = useMemo<PickerOption[]>(
    () => meta.heldItems.map((i) => ({
      id: i.id,
      name: i.name,
      icon: i.id === 0 ? undefined : <ItemSprite spriteKey={i.spriteKey} label={i.name} size={28} />,
      helpUrl: i.helpUrl,
      description: i.description,
    })),
    [meta.heldItems],
  );
  const statNames = meta.statNames;
  const abilityDescription = pk.options.abilities.find((a) => a.index === (draft.abilityIndex ?? pk.abilityIndex))?.description;
  const natureLabel = (n: Meta["natures"][number]) =>
    n.up < 0 ? t("editor.natureNeutral", { name: n.name }) : t("editor.natureStats", { name: n.name, up: statNames[n.up], down: statNames[n.down] });
  const gender = draft.gender ?? summary.gender;

  return (
    <>
      <div className="form-grid">
        <label className="field wide">
          <span>{t("editor.species")}</span>
          <Picker options={speciesOptions} typeFilter={meta.types} value={summary.species} disabled={busy} ariaLabel={t("editor.species")} onChange={(species) => applyNow({ species })} />
        </label>

        {pk.options.forms.length > 1 && (
          <label className="field wide">
            <span>{t("editor.form")}</span>
            <select value={summary.form} disabled={busy} onChange={(event) => applyNow({ form: Number(event.target.value) })}>
              {pk.options.forms.map((f) => <option key={f.form} value={f.form}>{f.name}</option>)}
            </select>
          </label>
        )}

        <label className="field">
          <span>{t("editor.nickname")}</span>
          <input
            value={draft.nickname ?? summary.nickname}
            maxLength={meta.maxNicknameLength}
            onChange={(event) => patch({ nickname: event.target.value })}
            placeholder={summary.speciesName}
          />
        </label>

        <label className="field">
          <span>{t("editor.level")}</span>
          <input type="number" min={1} max={100} value={draft.level ?? summary.level} onChange={(event) => patch({ level: numberOr(event.target.value, summary.level) })} />
        </label>

        <label className="field">
          <span>{t("editor.nature")}</span>
          <select value={draft.nature ?? pk.nature} onChange={(event) => patch({ nature: Number(event.target.value) })}>
            {meta.natures.map((n) => <option key={n.id} value={n.id}>{natureLabel(n)}</option>)}
          </select>
        </label>

        <label className="field">
          <span>{t("editor.ability")} <HelpLink url={pk.abilityHelpUrl} label="?" title={t("common.dittobaseItem", { name: pk.abilityName })} description={pk.abilityDescription} /></span>
          <select title={descriptionTitle(abilityDescription)} value={draft.abilityIndex ?? pk.abilityIndex} onChange={(event) => patch({ abilityIndex: Number(event.target.value) })}>
            {pk.options.abilities.map((a) => (
              <option key={a.index} value={a.index} title={descriptionTitle(a.description)}>{a.hidden ? t("editor.hidden", { name: a.name }) : a.name}</option>
            ))}
          </select>
        </label>

        <label className="field wide">
          <span>{t("editor.heldItem")} <HelpLink url={pk.itemHelpUrl} label="?" title={t("common.dittobaseItem", { name: summary.heldItemName })} description={pk.itemDescription} /></span>
          <Picker options={itemOptions} value={draft.heldItem ?? summary.heldItem} ariaLabel={t("editor.heldItem")} onChange={(heldItem) => patch({ heldItem })} />
        </label>

        <div className="field">
          <span>{t("editor.gender")}</span>
          <div className="segmented">
            {pk.options.genders.map((g) => (
              <button key={g} type="button" className={gender === g ? "active" : ""} onClick={() => patch({ gender: g })}>
                {g === 0 ? `♂ ${t("gender.male")}` : g === 1 ? `♀ ${t("gender.female")}` : t("gender.none")}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>{t("editor.friendship")}</span>
          <input type="number" min={0} max={255} value={draft.friendship ?? pk.friendship} onChange={(event) => patch({ friendship: numberOr(event.target.value, pk.friendship) })} />
        </label>

        <label className="check">
          <input type="checkbox" checked={draft.isShiny ?? summary.isShiny} onChange={(event) => patch({ isShiny: event.target.checked })} />
          {t("editor.shiny")}
        </label>
        <label className="check">
          <input type="checkbox" checked={draft.isEgg ?? summary.isEgg} onChange={(event) => patch({ isEgg: event.target.checked })} />
          {t("editor.isEgg")}
        </label>
      </div>

      <SectionBox label={t("editor.family")}>
        <h3>{t("editor.family")}</h3>
        <EvolutionFamily family={pk.family} current={summary} label={t("editor.family")} t={t} />
      </SectionBox>
    </>
  );
}

export function StatsTab({ pk, meta, draft, patch }: TabProps) {
  const t = useT();
  const ivs = draft.ivs ?? pk.ivs;
  const evs = draft.evs ?? pk.evs;
  const evTotal = evs.reduce((sum, v) => sum + v, 0);
  const overTotal = evTotal > meta.maxEvTotal;
  const nature = meta.natures.find((n) => n.id === (draft.nature ?? pk.nature));
  const baseTotal = pk.baseStats.reduce((sum, v) => sum + v, 0);
  const statsTotal = pk.stats.reduce((sum, v) => sum + v, 0);

  const setAt = (values: number[], index: number, value: number, max: number) =>
    values.map((v, i) => (i === index ? Math.max(0, Math.min(max, value)) : v));

  return (
    <div>
      <table className="stats-table">
        <thead>
          <tr><th>{t("stats.stat")}</th><th>{t("stats.base")}</th><th>IV</th><th>EV</th><th>{t("stats.total")}</th></tr>
        </thead>
        <tbody>
          {meta.statNames.map((name, i) => (
            <tr key={name}>
              <th scope="row">
                {name}
                {nature?.up === i && <span className="stat-up" title={t("stats.natureUp")}> ▲</span>}
                {nature?.down === i && <span className="stat-down" title={t("stats.natureDown")}> ▼</span>}
              </th>
              <td>
                <span className="base-bar"><span className={statTier(pk.baseStats[i])} style={{ width: `${Math.min(100, (pk.baseStats[i] / MAX_BAR) * 100)}%` }} /></span>
                {pk.baseStats[i]}
              </td>
              <td>
                <input type="number" min={0} max={meta.maxIv} value={ivs[i]} aria-label={t("stats.iv", { name })}
                  onChange={(event) => patch({ ivs: setAt(ivs, i, numberOr(event.target.value, 0), meta.maxIv) })} />
                <span className={ivs[i] >= meta.maxIv ? "value-bar iv-bar perfect" : "value-bar iv-bar"} aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (ivs[i] / meta.maxIv) * 100)}%` }} />
                </span>
              </td>
              <td>
                <input type="number" min={0} max={meta.maxEv} step={4} value={evs[i]} aria-label={t("stats.ev", { name })}
                  onChange={(event) => patch({ evs: setAt(evs, i, numberOr(event.target.value, 0), meta.maxEv) })} />
                <span className="value-bar ev-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (evs[i] / meta.maxEv) * 100)}%` }} />
                </span>
              </td>
              <td className="stat-total">{pk.stats[i]}</td>
            </tr>
          ))}
          <tr className="stats-sum-row">
            <th scope="row">{t("stats.sum")}</th>
            <td>{baseTotal}</td>
            <td />
            <td />
            <td className="stat-total">{statsTotal}</td>
          </tr>
        </tbody>
      </table>
      <p className={overTotal ? "ev-total over" : "ev-total"}>
        {t("stats.evUsed", { total: evTotal, max: meta.maxEvTotal })}{overTotal && t("stats.evOver")}
      </p>
      <div className="editor-actions">
        <button type="button" onClick={() => patch({ ivs: ivs.map(() => meta.maxIv) })}><Icon name="chevronsUp" />{t("stats.maxIvs")}</button>
        <button type="button" onClick={() => patch({ evs: evs.map(() => 0) })}><Icon name="rotate" />{t("stats.zeroEvs")}</button>
      </div>
      <p className="hint">{t("stats.hint")}</p>
    </div>
  );
}

export function MovesTab({ pk, meta, draft, patch }: TabProps) {
  const t = useT();
  const byId = useMemo(() => new Map(meta.moves.map((m) => [m.id, m])), [meta.moves]);

  const moves = draft.moves ?? pk.moves.map((m) => m.move);
  const ppUps = draft.ppUps ?? pk.moves.map((m) => m.ppUps);
  const relearn = draft.relearnMoves ?? pk.relearnMoves.map((m) => m.move);
  const replace = (values: number[], index: number, value: number) => values.map((v, i) => (i === index ? value : v));
  const [reference, setReference] = useState(DEFAULT_REFERENCE_DEFENSE);
  const typeIds = pk.types.map((type) => type.id);
  const damageOf = (info: MoveOption | undefined) =>
    info ? estimateDamage({ level: pk.summary.level, stats: pk.stats, move: info, defense: reference, stab: typeIds.includes(info.type) }) : null;

  return (
    <div>
      <h3>{t("moves.title")}</h3>
      <label className="reference-defense">
        {t("moves.reference")}
        <select value={reference} aria-label={t("moves.reference")} title={t("moves.referenceHint")} onChange={(event) => setReference(Number(event.target.value))}>
          {REFERENCE_DEFENSES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <div className="move-list">
        {moves.map((move, i) => {
          const info = byId.get(move);
          const damage = damageOf(info);
          return (
            <div className="move-row" key={i}>
              <MoveSelector moves={meta.moves} value={move} ariaLabel={t("moves.move", { n: i + 1 })} onChange={(id) => patch({ moves: replace(moves, i, id) })} />
              <label className="pp-ups">
                {t("moves.ppUps")}
                <select value={ppUps[i]} disabled={move === 0} onChange={(event) => patch({ ppUps: replace(ppUps, i, Number(event.target.value)) })}>
                  {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <span className="move-damage" title={t("moves.damageHint", { defense: reference })}>
                {damage ? `${damageText(damage)} ${t("moves.damageUnit")}` : damageText(null)}
              </span>
              <HelpLink url={info?.helpUrl} label={t("common.help")} title={info ? t("common.dittobaseItem", { name: info.name }) : undefined} description={info?.description} />
            </div>
          );
        })}
      </div>

      {pk.summary.species > 0 && pk.relearnMoves.length > 0 && (
        <>
          <h3>{t("moves.relearn")}</h3>
          <div className="move-list">
            {relearn.map((move, i) => (
              <div className="move-row" key={i}>
                <MoveSelector moves={meta.moves} value={move} variant="compact" ariaLabel={t("moves.relearnN", { n: i + 1 })} onChange={(id) => patch({ relearnMoves: replace(relearn, i, id) })} />
              </div>
            ))}
          </div>
        </>
      )}

      <Learnset
        learnset={pk.learnset}
        level={pk.summary.level}
        moves={moves}
        ppUps={ppUps}
        moveName={(id) => (id === 0 ? "—" : byId.get(id)?.name ?? String(id))}
        onEquip={(result) => patch(result)}
      />
    </div>
  );
}

function OriginTab({ pk, meta, draft, patch }: TabProps) {
  const t = useT();
  const ballOptions = useMemo<PickerOption[]>(
    () => meta.balls.map((b) => ({ id: b.id, name: b.name, icon: <ItemSprite spriteKey={b.spriteKey} label={b.name} size={28} /> })),
    [meta.balls],
  );
  const locationOptions = useMemo<PickerOption[]>(() => meta.locations.map((l) => ({ id: l.id, name: l.name })), [meta.locations]);
  const eggOptions = useMemo<PickerOption[]>(() => meta.eggLocations.map((l) => ({ id: l.id, name: l.name })), [meta.eggLocations]);

  return (
    <div className="form-grid">
      <label className="field">
        <span>{t("origin.ot")}</span>
        <input value={draft.otName ?? pk.otName} maxLength={meta.maxTrainerNameLength} onChange={(event) => patch({ otName: event.target.value })} />
      </label>
      <label className="field">
        <span>{t("origin.otGender")}</span>
        <select value={draft.otGender ?? pk.otGender} onChange={(event) => patch({ otGender: Number(event.target.value) })}>
          <option value={0}>{t("origin.boy")}</option>
          <option value={1}>{t("origin.girl")}</option>
        </select>
      </label>
      <label className="field">
        <span>{t("origin.tid")}</span>
        <input type="number" min={0} value={draft.tid ?? pk.tid} onChange={(event) => patch({ tid: numberOr(event.target.value, pk.tid) })} />
      </label>
      <label className="field">
        <span>{t("origin.sid")}</span>
        <input type="number" min={0} value={draft.sid ?? pk.sid} onChange={(event) => patch({ sid: numberOr(event.target.value, pk.sid) })} />
      </label>
      <label className="field wide">
        <span>{t("origin.ball")}</span>
        <Picker options={ballOptions} value={draft.ball ?? pk.ball} ariaLabel={t("origin.ball")} onChange={(ball) => patch({ ball })} />
      </label>
      <label className="field wide">
        <span>{t("origin.metLocation")}</span>
        <Picker options={locationOptions} value={draft.metLocation ?? pk.metLocation} placeholder={pk.metLocationName || t("common.choose")} ariaLabel={t("origin.metLocation")} onChange={(metLocation) => patch({ metLocation })} />
      </label>
      <label className="field">
        <span>{t("origin.metLevel")}</span>
        <input type="number" min={0} max={100} value={draft.metLevel ?? pk.metLevel} onChange={(event) => patch({ metLevel: numberOr(event.target.value, pk.metLevel) })} />
      </label>
      <label className="field">
        <span>{t("origin.metDate")}</span>
        <input type="date" value={draft.metDate ?? pk.metDate ?? ""} onChange={(event) => event.target.value && patch({ metDate: event.target.value })} />
      </label>
      <label className="field wide">
        <span>{t("origin.eggLocation")}</span>
        <Picker options={eggOptions} value={draft.eggLocation ?? pk.eggLocation} placeholder={t("common.none")} ariaLabel={t("origin.eggLocation")} onChange={(eggLocation) => patch({ eggLocation })} />
      </label>
      <label className="field">
        <span>{t("origin.version")}</span>
        <select value={draft.version ?? pk.version} onChange={(event) => patch({ version: Number(event.target.value) })}>
          {!meta.versions.some((v) => v.id === pk.version) && <option value={pk.version}>{pk.versionName}</option>}
          {meta.versions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{t("origin.language")}</span>
        <select value={draft.language ?? pk.language} onChange={(event) => patch({ language: Number(event.target.value) })}>
          {meta.languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <label className="check wide">
        <input type="checkbox" checked={draft.fateful ?? pk.fateful} onChange={(event) => patch({ fateful: event.target.checked })} />
        {t("origin.fateful")}
      </label>
      <p className="muted wide mono">{t("origin.ids", { pid: pk.pid, ec: pk.encryptionConstant, exp: pk.exp })}</p>
    </div>
  );
}

function LegalityTab({ saveId, loc, pk }: { saveId: string; loc: SlotRef; pk: PokemonDetail }) {
  const t = useT();
  const report = useQuery({
    queryKey: ["legality", saveId, loc.kind, loc.box, loc.slot, pk.pid, pk.summary.level, pk.summary.species],
    queryFn: () => api.legality(saveId, loc),
  });
  const data = report.data ?? pk.legality;
  return (
    <div>
      <p>
        <span className={`legal-pill ${data.valid ? "ok" : "bad"}`}>{data.valid ? t("editor.legal") : t("editor.illegal")}</span>
        {data.encounter && <span className="muted">{t("legality.encounter", { name: data.encounter })}</span>}
      </p>
      <pre className="legality-report">{data.report}</pre>
      <p className="hint">{t("legality.hint")}</p>
    </div>
  );
}

/**
 * The sprite or name of the edited Pokémon as a link to its Pokédex entry: a plain click opens it in this tab,
 * a modified click (new tab or window) follows the href. Without `onOpen`, or for eggs, the children stay as they are.
 */
function PokedexLink({ species, name, saveId, enabled, onOpen, children }: {
  species: number; name: string; saveId: string; enabled: boolean; onOpen?: (species: number) => void; children: ReactNode;
}) {
  const t = useT();
  if (!onOpen || !enabled || species <= 0) return <>{children}</>;
  const label = t("editor.openPokedex", { name });
  return (
    <a className="editor-pokedex-link" href={pokedexEntryUrl(species, saveId)} title={label} aria-label={label}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen(species);
      }}>
      {children}
    </a>
  );
}
