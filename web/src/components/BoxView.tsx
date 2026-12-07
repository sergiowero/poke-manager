import { useState, type DragEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, sameSlot } from "../api";
import type { NamedOption, PokemonSummary, SaveInfo, SlotRef } from "../types";
import { matchesTypes } from "../search";
import { useT } from "../I18nProvider";
import { GenderIcon, ItemSprite, PokemonSprite, haloClass } from "./common";
import { TypeFilter } from "./TypeFilter";
import { CopyNameButton } from "./CopyNameButton";
import { Icon } from "./Icon";

const DRAG_TYPE = "application/x-poke-manager-slot";

interface Props {
  saveId: string;
  info: SaveInfo;
  box: number;
  onBoxChange: (box: number) => void;
  selected: SlotRef | null;
  onSelect: (loc: SlotRef) => void;
  /** Moves (or with copy=true clones) a Pokémon between slots. */
  onTransfer: (from: SlotRef, to: SlotRef, copy: boolean) => void;
  /** Types the filter can offer (the save's meta); without them the filter is not shown. */
  types?: NamedOption[];
}

/** Whether a slot is dimmed by the type filter: empty slots and eggs never match a non-empty filter. */
export const isDimmedByTypes = (pokemon: PokemonSummary, selected: number[]) =>
  selected.length > 0 && (pokemon.empty || pokemon.isEgg || !matchesTypes(pokemon.types, selected));

export function BoxView({ saveId, info, box, onBoxChange, selected, onSelect, onTransfer, types = [] }: Props) {
  const t = useT();
  const [typeFilter, setTypeFilter] = useState<number[]>([]);
  const boxes = useQuery({ queryKey: ["boxes", saveId], queryFn: () => api.boxes(saveId) });
  const current = useQuery({ queryKey: ["box", saveId, box], queryFn: () => api.box(saveId, box) });
  const party = useQuery({ queryKey: ["party", saveId], queryFn: () => api.party(saveId), enabled: info.partyCount > 0 || info.generation > 0 });

  const step = (delta: number) => onBoxChange((box + delta + info.boxCount) % info.boxCount);
  const columns = info.boxSlotCount === 20 ? 5 : 6;

  return (
    <div className="box-view">
      {types.length > 0 && <TypeFilter className="box-type-filter" types={types} selected={typeFilter} onChange={setTypeFilter} />}
      {party.data && party.data.length > 0 && (
        <section className="panel party-panel">
          <h2><Icon name="user" size={18} />{t("box.party")}</h2>
          <div className="party-grid">
            {party.data.map((pokemon) => (
              <SlotCell key={pokemon.loc.slot} pokemon={pokemon} selected={sameSlot(selected, pokemon.loc)} dimmed={isDimmedByTypes(pokemon, typeFilter)} onSelect={onSelect} onTransfer={onTransfer} />
            ))}
          </div>
        </section>
      )}

      <section className="panel box-panel">
        <header className="box-header">
          <button type="button" className="icon-button" onClick={() => step(-1)} aria-label={t("box.prev")}><Icon name="chevronLeft" size={18} /></button>
          <select value={box} onChange={(event) => onBoxChange(Number(event.target.value))} aria-label={t("box.label")}>
            {(boxes.data ?? [{ index: box, name: current.data?.name ?? t("box.default", { n: box + 1 }), count: 0 }]).map((b) => (
              <option key={b.index} value={b.index}>
                {b.name} ({b.count}/{info.boxSlotCount})
              </option>
            ))}
          </select>
          <button type="button" className="icon-button" onClick={() => step(1)} aria-label={t("box.next")}><Icon name="chevronRight" size={18} /></button>
        </header>
        <div className="box-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {current.data?.slots.map((pokemon) => (
            <SlotCell key={pokemon.loc.slot} pokemon={pokemon} selected={sameSlot(selected, pokemon.loc)} dimmed={isDimmedByTypes(pokemon, typeFilter)} onSelect={onSelect} onTransfer={onTransfer} />
          ))}
          {current.isLoading && <p className="muted">{t("box.loading")}</p>}
        </div>
        <p className="hint">{t("box.hint")}</p>
      </section>
    </div>
  );
}

function SlotCell({ pokemon, selected, dimmed, onSelect, onTransfer }: {
  pokemon: PokemonSummary;
  selected: boolean;
  dimmed: boolean;
  onSelect: (loc: SlotRef) => void;
  onTransfer: (from: SlotRef, to: SlotRef, copy: boolean) => void;
}) {
  const t = useT();
  const [over, setOver] = useState(false);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const raw = event.dataTransfer.getData(DRAG_TYPE);
    if (!raw) return;
    const from = JSON.parse(raw) as SlotRef;
    if (!sameSlot(from, pokemon.loc)) onTransfer(from, pokemon.loc, event.altKey);
  };

  const classes = ["slot", pokemon.empty ? "empty" : "", selected ? "selected" : "", over ? "drop-target" : "", pokemon.locked ? "locked" : "", dimmed ? "type-dim" : "", pokemon.empty ? "" : haloClass(pokemon.types)].join(" ");
  const label = pokemon.empty ? t("slot.empty") : t("slot.label", { name: pokemon.speciesName, level: pokemon.level });

  return (
    <div className="slot-cell">
      <button
        type="button"
        className={classes}
        aria-label={label}
        aria-pressed={selected}
        draggable={!pokemon.empty && !pokemon.locked}
        onClick={() => onSelect(pokemon.loc)}
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(pokemon.loc));
          event.dataTransfer.effectAllowed = "copyMove";
        }}
        onDragOver={(event) => {
          if (pokemon.locked || !event.dataTransfer.types.includes(DRAG_TYPE)) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        {pokemon.empty ? (
          <span className="slot-plus"><Icon name="plus" size={18} /></span>
        ) : (
          <>
            <span className="slot-art">
              <PokemonSprite spriteKey={pokemon.spriteKey} label={pokemon.speciesName} size={64} />
              {pokemon.itemSpriteKey && (
                <span className="slot-item"><ItemSprite spriteKey={pokemon.itemSpriteKey} label={pokemon.heldItemName} size={22} /></span>
              )}
            </span>
            <span className="slot-name">{pokemon.isEgg ? t("slot.egg") : pokemon.speciesName}</span>
            {pokemon.isNicknamed && !pokemon.isEgg && <span className="slot-nick">“{pokemon.nickname}”</span>}
            <span className="slot-meta">
              {t("slot.level", { level: pokemon.level })} <GenderIcon gender={pokemon.gender} />
              {pokemon.isShiny && <span className="shiny" title={t("slot.shiny")}>★</span>}
              {!pokemon.legal && <span className="illegal" title={t("slot.illegal")}>!</span>}
            </span>
          </>
        )}
      </button>
      {!pokemon.empty && !pokemon.isEgg && <CopyNameButton className="slot-copy" speciesName={pokemon.speciesName} formName={pokemon.formName} t={t} />}
    </div>
  );
}
