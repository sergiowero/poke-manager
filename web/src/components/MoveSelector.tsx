import { useMemo } from "react";
import { useT } from "../I18nProvider";
import { moveOptionsFor } from "../moveStats";
import type { MoveOption } from "../types";
import { Picker } from "./common";
import { MoveCard, type MoveCardVariant } from "./MoveCard";

/**
 * The standard move picker: the same search, keys and help links as any Picker, but every option and the chosen value
 * are drawn as a MoveCard, so a long name is read whole. The «full» variant shows the stats; «compact» only name and type.
 */
export function MoveSelector({ moves, value, onChange, ariaLabel, variant = "full" }: {
  moves: MoveOption[];
  value: number;
  onChange: (id: number) => void;
  ariaLabel: string;
  variant?: MoveCardVariant;
}) {
  const t = useT();
  const options = useMemo(() => moveOptionsFor(moves, t), [moves, t]);
  const byId = useMemo(() => new Map(moves.map((m) => [m.id, m])), [moves]);
  const card = (id: number) => {
    const move = byId.get(id);
    return move ? <MoveCard move={move} variant={variant} empty={id === 0} /> : null;
  };

  return (
    <Picker
      className="move-selector"
      options={options}
      value={value}
      ariaLabel={ariaLabel}
      onChange={onChange}
      renderOption={(option) => card(option.id)}
      renderValue={(option) => card(option.id)}
    />
  );
}
