import { advantagePill } from "../matchup";
import type { MessageKey, Params } from "../i18n";
import type { MatchupMove } from "../types";

/** «Hits ×N» badge for a party member whose best move is super effective against the target; nothing below ×2. */
export function AdvantagePill({ bestMove, t }: { bestMove: Pick<MatchupMove, "effectiveness"> | null; t: (key: MessageKey, params?: Params) => string }) {
  const pill = advantagePill(bestMove, t);
  if (!pill) return null;
  return <span className="advantage-pill" role="img" title={pill.label} aria-label={pill.label}>{pill.text}</span>;
}
