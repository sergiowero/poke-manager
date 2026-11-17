import { useEffect, useRef, useState } from "react";
import { equipMove, firstEmptySlot, isEquipped, levelMark, type EquippedMoves, type LevelMark } from "../equip";
import type { MessageKey } from "../i18n";
import { useT } from "../I18nProvider";
import type { Learnset as LearnsetData } from "../types";
import { HelpLink, TypeBadge } from "./common";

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

const MARK_LABEL: Record<LevelMark, MessageKey> = {
  start: "learnset.start",
  evolve: "learnset.evolve",
  locked: "learnset.locked",
};

interface RowProps {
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

function MoveRow({ move, name, type, typeName, pp, helpUrl, lead, mark, equipped, onEquip }: RowProps) {
  const t = useT();
  return (
    <li className={`learn-row${mark === "locked" ? " locked" : ""}`} data-move={move}>
      <span className="learn-lead">{lead}</span>
      <span className="learn-name">
        {name}
        {mark && <span className={`learn-mark ${mark}`}>{t(MARK_LABEL[mark])}</span>}
      </span>
      {typeName ? <TypeBadge type={type} name={typeName} /> : <span />}
      <span className="learn-pp">{t("learnset.pp", { pp })}</span>
      {helpUrl ? <HelpLink url={helpUrl} label={t("common.help")} title={t("common.dittobaseItem", { name })} /> : <span />}
      <button type="button" disabled={equipped} title={equipped ? t("learnset.equipped") : undefined} onClick={onEquip}>{t("learnset.equip")}</button>
    </li>
  );
}

/** The «Movimientos por nivel» and «MT y MO» boxes of the Moves tab, each row with an Equip button. */
export function Learnset({ learnset, level, moves, ppUps, moveName, onEquip }: Props) {
  const t = useT();
  const [choosing, setChoosing] = useState<number | null>(null);
  const chooser = useRef<HTMLDivElement>(null);

  // The chooser sits above the boxes: bring it into view and focus it so a click on a low row has a visible reaction.
  useEffect(() => {
    if (choosing === null) return;
    chooser.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    chooser.current?.querySelector("button")?.focus();
  }, [choosing]);

  const equip = (move: number) => {
    if (firstEmptySlot(moves) < 0) {
      setChoosing(move);
      return;
    }
    const result = equipMove(moves, ppUps, move);
    if (result) onEquip(result);
  };

  const replace = (index: number) => {
    const result = choosing === null ? null : equipMove(moves, ppUps, choosing, index);
    setChoosing(null);
    if (result) onEquip(result);
  };

  const machineLabel = (kind: string, number: number) =>
    t(kind === "HM" ? "learnset.hm" : "learnset.tm", { n: String(number).padStart(2, "0") });

  return (
    <>
      {choosing !== null && (
        <div ref={chooser} className="learn-replace" role="group" aria-label={t("learnset.replaceTitle", { name: moveName(choosing) })}>
          <p>{t("learnset.replaceTitle", { name: moveName(choosing) })}</p>
          <div className="learn-replace-options">
            {moves.map((move, i) => (
              <button type="button" key={i} onClick={() => replace(i)}>{t("learnset.replaceSlot", { n: i + 1, name: moveName(move) })}</button>
            ))}
            <button type="button" className="link-button" onClick={() => setChoosing(null)}>{t("learnset.cancel")}</button>
          </div>
        </div>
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
                onEquip={() => equip(m.move)}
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
                onEquip={() => equip(m.move)}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
