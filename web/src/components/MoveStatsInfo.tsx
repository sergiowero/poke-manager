import type { MessageKey, Params } from "../i18n";
import { useT } from "../I18nProvider";
import { accuracyText, categoryKey, powerText } from "../moveStats";
import type { MoveStats } from "../types";

type T = (key: MessageKey, params?: Params) => string;

/** The cells, for views that already receive their translator as a prop. */
export function MoveStatsCells({ category, power, accuracy, t }: MoveStats & { t: T }) {
  return (
    <span className="move-stats">
      <span className={`move-category category-${category}`} title={t("moves.category")}>{t(categoryKey(category))}</span>
      <span className="move-power" title={t("moves.power")}>{powerText({ category, power })}</span>
      <span className="move-accuracy" title={t("moves.accuracy")}>{accuracyText({ accuracy })}</span>
    </span>
  );
}

/** Category, power and accuracy of a move, as three short cells next to its type and PP. */
export function MoveStatsInfo(stats: MoveStats) {
  return <MoveStatsCells {...stats} t={useT()} />;
}
