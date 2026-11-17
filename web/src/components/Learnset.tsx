import { useEffect, useRef, useState, type Ref } from "react";
import { equipMove, firstEmptySlot, isEquipped, levelMark, pendingMove, pressEquip, type EquippedMoves, type LevelMark } from "../equip";
import type { MessageKey } from "../i18n";
import { useT } from "../I18nProvider";
import type { Learnset as LearnsetData, MoveStats } from "../types";
import { HelpLink, TypeBadge } from "./common";
import { MoveStatsInfo } from "./MoveStatsInfo";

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
        <button type="button" className="link-button" onClick={onCancel}>{cancelLabel}</button>
      </div>
    </div>
  );
}

const MARK_LABEL: Record<LevelMark, MessageKey> = {
  start: "learnset.start",
  evolve: "learnset.evolve",
  locked: "learnset.locked",
};

interface RowProps extends MoveStats {
  move: number;
  name: string;
  type: number;
  typeName: string;
  pp: number;
  helpUrl: string | null;
  lead: string;
  mark?: LevelMark | null;
  equipped: boolean;
  onEquip: () => void;
}

function MoveRow({ move, name, type, typeName, pp, category, power, accuracy, helpUrl, lead, mark, equipped, onEquip }: RowProps) {
  const t = useT();
  return (
    <li className={`learn-row${mark === "locked" ? " locked" : ""}`} data-move={move}>
      <span className="learn-lead">{lead}</span>
      <span className="learn-name">
        {name}
        {mark && <span className={`learn-mark ${mark}`}>{t(MARK_LABEL[mark])}</span>}
      </span>
      {typeName ? <TypeBadge type={type} name={typeName} /> : <span />}
      <MoveStatsInfo category={category} power={power} accuracy={accuracy} />
      <span className="learn-pp">{t("learnset.pp", { pp })}</span>
      {helpUrl ? <HelpLink url={helpUrl} label={t("common.help")} title={t("common.dittobaseItem", { name })} /> : <span />}
      <button type="button" disabled={equipped} title={equipped ? t("learnset.equipped") : undefined} onClick={onEquip}>{t("learnset.equip")}</button>
    </li>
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
}

/** The boxes and the replace chooser, with no state of their own. */
export function LearnsetView({ learnset, level, moves, moveName, t, choosing, onPress, onReplace, onCancel, chooserRef }: ViewProps) {
  const machineLabel = (kind: string, number: number) =>
    t(kind === "HM" ? "learnset.hm" : "learnset.tm", { n: String(number).padStart(2, "0") });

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

      <section className="learn-box">
        <h3>{t("learnset.levelTitle")}</h3>
        {learnset.levelUp.length === 0 ? (
          <p className="muted">{t("learnset.empty")}</p>
        ) : (
          <ul className="learn-list">
            {learnset.levelUp.map((m, i) => (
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
        {learnset.machines.length === 0 ? (
          <p className="muted">{t("learnset.empty")}</p>
        ) : (
          <ul className="learn-list">
            {learnset.machines.map((m) => (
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
    />
  );
}
