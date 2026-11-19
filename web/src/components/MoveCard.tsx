import { useT } from "../I18nProvider";
import type { MoveStats } from "../types";
import { TypeBadge, descriptionTitle } from "./common";
import { MoveStatsCells } from "./MoveStatsInfo";

/** What a MoveCard needs to draw a move; move options, equipped slots and learnset entries all fit. */
export interface MoveCardData extends MoveStats {
  name: string;
  type: number;
  typeName: string;
  pp: number;
  /** Game text of the move, shown as the tooltip of its name. */
  description?: string | null;
}

/** «full» has name, type, category, power, accuracy and PP; «compact» only name and type. */
export type MoveCardVariant = "full" | "compact";

/** The standard card of a move, drawn the same everywhere. The empty move («—») shows only its name. */
export function MoveCard({ move, variant = "full", empty = false }: { move: MoveCardData; variant?: MoveCardVariant; empty?: boolean }) {
  const t = useT();
  return (
    <span className={`move-card move-card-${variant}${empty ? " move-card-empty" : ""}`}>
      <span className="move-card-head">
        <span className="move-card-name" title={descriptionTitle(move.description)}>{move.name}</span>
        {!empty && <TypeBadge type={move.type} name={move.typeName} />}
      </span>
      {!empty && variant === "full" && (
        <span className="move-card-stats">
          <MoveStatsCells category={move.category} power={move.power} accuracy={move.accuracy} t={t} />
          <span className="move-card-pp">{t("learnset.pp", { pp: move.pp })}</span>
        </span>
      )}
    </span>
  );
}
