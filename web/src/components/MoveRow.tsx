import type { MessageKey } from "../i18n";
import { useT } from "../I18nProvider";
import type { LevelMark } from "../equip";
import { HelpLink } from "./common";
import { MoveCard, type MoveCardData } from "./MoveCard";
import { Icon } from "./Icon";

const MARK_LABEL: Record<LevelMark, MessageKey> = {
  start: "learnset.start",
  evolve: "learnset.evolve",
  locked: "learnset.locked",
};

export interface MoveRowProps extends MoveCardData {
  /** Id of the move. */
  move: number;
  helpUrl: string | null;
  /** Text at the start of the row: «Nv. N», «—» or the TM/HM number. */
  lead: string;
  mark?: LevelMark | null;
  equipped: boolean;
  onEquip: () => void;
}

/** The standard row of a learnable move: lead, MoveCard, level mark, help link and Equip button. */
export function MoveRow({ move, helpUrl, lead, mark, equipped, onEquip, ...card }: MoveRowProps) {
  const t = useT();
  return (
    <li className={`learn-row${mark === "locked" ? " locked" : ""}`} data-move={move}>
      <span className="learn-lead">{lead}</span>
      <span className="learn-name">
        <MoveCard move={card} />
        {mark && <span className={`learn-mark ${mark}`}>{t(MARK_LABEL[mark])}</span>}
      </span>
      {helpUrl ? <HelpLink url={helpUrl} label={t("common.help")} title={t("common.dittobaseItem", { name: card.name })} description={card.description} /> : <span />}
      <button type="button" disabled={equipped} title={equipped ? t("learnset.equipped") : undefined} onClick={onEquip}><Icon name={equipped ? "check" : "plus"} size={14} />{t("learnset.equip")}</button>
    </li>
  );
}
