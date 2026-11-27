import { useEffect, useRef, useState, type Ref } from "react";
import { equipMove, firstEmptySlot, isEquipped, levelMark, pendingMove, pressEquip, type EquippedMoves } from "../equip";
import { useT } from "../I18nProvider";
import type { Learnset as LearnsetData } from "../types";
import { availableCategories, availableTypes, filterLearnset, NO_FILTER, type LearnsetFilter } from "../learnsetFilter";
import { categoryKey } from "../moveStats";
import type { MoveCategory } from "../types";
import { MoveRow } from "./MoveRow";
import { TypeFilter } from "./TypeFilter";
import { Icon } from "./Icon";

interface Props {
  learnset: LearnsetData;
  /** Level of the Pokémon, to flag the moves it has not reached yet. */
  level: number;
  /** The four moves in the draft (0 is an empty slot). */
  moves: number[];
  ppUps: number[];
  moveName: (move: number) => string;
  onEquip: (result: EquippedMoves) => void;
}

/** The handler of a slot button in the replace chooser: swaps the pending move into that slot and closes the chooser. */
export function replaceHandler(
  moves: number[],
  ppUps: number[],
  choosing: number | null,
  done: { onEquip: (result: EquippedMoves) => void; close: () => void },
) {
  return (index: number) => {
    // Only a full row has something to replace: if a slot was emptied meanwhile, equipMove would fill that slot instead of the chosen one.
    const result = choosing === null || firstEmptySlot(moves) >= 0 ? null : equipMove(moves, ppUps, choosing, index);
    done.close();
    if (result) done.onEquip(result);
  };
}

interface ChooserProps {
  title: string;
  slotLabels: string[];
  cancelLabel: string;
  onPick: (index: number) => void;
  onCancel: () => void;
  innerRef?: Ref<HTMLDivElement>;
}

/** Asks which of the four equipped moves the pending one replaces. */
export function ReplaceChooser({ title, slotLabels, cancelLabel, onPick, onCancel, innerRef }: ChooserProps) {
  return (
    <div ref={innerRef} className="learn-replace" role="group" aria-label={title}>
      <p>{title}</p>
      <div className="learn-replace-options">
        {slotLabels.map((label, i) => (
          <button type="button" key={i} onClick={() => onPick(i)}>{label}</button>
        ))}
        <button type="button" className="link-button" onClick={onCancel}><Icon name="x" size={14} />{cancelLabel}</button>
      </div>
    </div>
  );
}

interface ViewProps extends Props {
  t: ReturnType<typeof useT>;
  /** The move waiting for a slot to replace (already checked against the draft), or null. */
  choosing: number | null;
  onPress: (move: number) => void;
  onReplace: (index: number) => void;
  onCancel: () => void;
  chooserRef?: Ref<HTMLDivElement>;
  filter: LearnsetFilter;
  onFilterChange: (filter: LearnsetFilter) => void;
}

interface FilterBarProps {
  learnset: LearnsetData;
  filter: LearnsetFilter;
  t: ReturnType<typeof useT>;
  onChange: (filter: LearnsetFilter) => void;
}

/** Filter by type (selector with chips) and by category (toggle chips), offering only what the learnset has. */
export function LearnsetFilterBar({ learnset, filter, t, onChange }: FilterBarProps) {
  const categories = availableCategories(learnset);
  const selected = categories.filter((c) => filter.categories.includes(c));
  const group = useRef<HTMLDivElement>(null);
  // The clear button leaves the page once nothing is selected: keep the keyboard in the filter by moving focus to the first chip.
  const clear = () => {
    onChange({ ...filter, categories: [] });
    (group.current?.querySelector("button.learn-category-chip") as HTMLElement | null)?.focus();
  };
  const toggle = (category: MoveCategory) =>
    onChange({ ...filter, categories: filter.categories.includes(category) ? filter.categories.filter((c) => c !== category) : [...filter.categories, category] });

  return (
    <div className="learn-filters">
      <TypeFilter
        className="learn-type-filter"
        types={availableTypes(learnset)}
        selected={filter.types}
        onChange={(types) => onChange({ ...filter, types })}
      />
      <div ref={group} className="learn-category-filter" role="group" aria-label={t("learnset.filterCategories")}>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            className="learn-category-chip"
            aria-pressed={selected.includes(category)}
            onClick={() => toggle(category)}
          >
            {t(categoryKey(category))}
          </button>
        ))}
        {selected.length > 0 && (
          <button type="button" className="learn-category-clear" onClick={clear}>
            <Icon name="x" size={14} />
            {t("learnset.clearCategories")}
          </button>
        )}
      </div>
    </div>
  );
}

/** The boxes and the replace chooser, with no state of their own. */
export function LearnsetView({ learnset, level, moves, moveName, t, choosing, onPress, onReplace, onCancel, chooserRef, filter, onFilterChange }: ViewProps) {
  const machineLabel = (kind: string, number: number) =>
    t(kind === "HM" ? "learnset.hm" : "learnset.tm", { n: String(number).padStart(2, "0") });
  const shown = filterLearnset(learnset, filter);
  const hasMoves = learnset.levelUp.length + learnset.machines.length > 0;
  const emptyText = (total: number) => t(total === 0 ? "learnset.empty" : "learnset.noMatch");

  return (
    <>
      {choosing !== null && (
        <ReplaceChooser
          innerRef={chooserRef}
          title={t("learnset.replaceTitle", { name: moveName(choosing) })}
          slotLabels={moves.map((move, i) => t("learnset.replaceSlot", { n: i + 1, name: moveName(move) }))}
          cancelLabel={t("learnset.cancel")}
          onPick={onReplace}
          onCancel={onCancel}
        />
      )}

      {hasMoves && <LearnsetFilterBar learnset={learnset} filter={filter} t={t} onChange={onFilterChange} />}

      <section className="learn-box">
        <h3>{t("learnset.levelTitle")}</h3>
        {shown.levelUp.length === 0 ? (
          <p className="muted">{emptyText(learnset.levelUp.length)}</p>
        ) : (
          <ul className="learn-list">
            {shown.levelUp.map((m, i) => (
              <MoveRow
                key={`${m.move}-${m.level}-${i}`}
                {...m}
                lead={m.level === 0 ? "—" : t("learnset.level", { level: m.level })}
                mark={levelMark(m.level, level)}
                equipped={isEquipped(moves, m.move)}
                onEquip={() => onPress(m.move)}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="learn-box">
        <h3>{t("learnset.machinesTitle")}</h3>
        {shown.machines.length === 0 ? (
          <p className="muted">{emptyText(learnset.machines.length)}</p>
        ) : (
          <ul className="learn-list">
            {shown.machines.map((m) => (
              <MoveRow
                key={`${m.kind}-${m.number}`}
                {...m}
                lead={machineLabel(m.kind, m.number)}
                equipped={isEquipped(moves, m.move)}
                onEquip={() => onPress(m.move)}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** The «Movimientos por nivel» and «MT y MO» boxes of the Moves tab, each row with an Equip button. */
export function Learnset(props: Props) {
  const t = useT();
  const { moves, ppUps, onEquip } = props;
  const [asked, setAsked] = useState<number | null>(null);
  const [filter, setFilter] = useState<LearnsetFilter>(NO_FILTER);
  const chooser = useRef<HTMLDivElement>(null);
  // The draft can change while the chooser is open (a slot emptied, or the move equipped elsewhere): the question then no longer applies.
  const choosing = pendingMove(asked, moves);

  useEffect(() => {
    if (asked !== null && choosing === null) setAsked(null);
  }, [asked, choosing]);

  // The chooser sits above the boxes: bring it into view and focus it so a click on a low row has a visible reaction.
  useEffect(() => {
    if (choosing === null) return;
    chooser.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    chooser.current?.querySelector("button")?.focus();
  }, [choosing]);

  return (
    <LearnsetView
      {...props}
      t={t}
      choosing={choosing}
      onPress={(move) => pressEquip(moves, ppUps, move, { onEquip, choose: setAsked })}
      onReplace={replaceHandler(moves, ppUps, choosing, { onEquip, close: () => setAsked(null) })}
      onCancel={() => setAsked(null)}
      chooserRef={chooser}
      filter={filter}
      onFilterChange={setFilter}
    />
  );
}
