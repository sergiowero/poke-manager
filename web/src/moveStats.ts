import type { MessageKey } from "./i18n";
import type { PickerOption } from "./components/common";
import type { MoveOption, MoveStats } from "./types";

const DASH = "—";

/** Power as text: status moves and moves without power show «—», never 0. */
export const powerText = ({ category, power }: Pick<MoveStats, "category" | "power">) =>
  category === 0 || power <= 0 ? DASH : String(power);

/** Accuracy as text: a move that never misses (null) shows «—», never 0%. */
export const accuracyText = ({ accuracy }: Pick<MoveStats, "accuracy">) => (accuracy === null ? DASH : `${accuracy}%`);

export const categoryKey = (category: MoveStats["category"]): MessageKey => `moves.category.${category}`;

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/** Options of the move picker: the detail line has type, PP, category, power and accuracy; the empty move «—» has none. */
export const moveOptionsFor = (moves: MoveOption[], t: Translate): PickerOption[] =>
  moves.map((m) => ({
    id: m.id,
    name: m.name,
    detail: m.id === 0
      ? undefined
      : t("moves.pickerDetail", { type: m.typeName, pp: m.pp, category: t(categoryKey(m.category)), power: powerText(m), accuracy: accuracyText(m) }),
    helpUrl: m.helpUrl,
    description: m.description,
  }));
