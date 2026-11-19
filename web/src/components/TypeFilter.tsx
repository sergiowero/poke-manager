import { useEffect, useRef } from "react";
import { useT } from "../I18nProvider";
import type { NamedOption } from "../types";
import { TypeBadge } from "./common";

/**
 * Filter by type: a selector to add types one by one (those already chosen are not offered again),
 * the chosen ones as removable chips, and a button to clear them all. An empty selection filters nothing.
 */
export function TypeFilter({ types, selected, onChange, className }: {
  types: NamedOption[];
  selected: number[];
  onChange: (selected: number[]) => void;
  className?: string;
}) {
  const t = useT();
  const select = useRef<HTMLSelectElement>(null);
  const refocus = useRef(false);
  // A removed chip (or the clear button) leaves the page: keep the keyboard on the filter by moving focus to its selector.
  useEffect(() => {
    if (refocus.current) { refocus.current = false; select.current?.focus(); }
  }, [selected]);
  const remove = (next: number[]) => { refocus.current = true; onChange(next); };
  const offered = types.filter((type) => !selected.includes(type.id));
  const chosen = selected.map((id) => types.find((type) => type.id === id)).filter((type): type is NamedOption => !!type);

  return (
    <div className={className ? `type-filter ${className}` : "type-filter"}>
      <select
        ref={select}
        className="type-filter-select"
        aria-label={t("typeFilter.add")}
        value=""
        disabled={offered.length === 0}
        onChange={(event) => {
          const id = Number(event.target.value);
          if (event.target.value !== "" && !selected.includes(id)) onChange([...selected, id]);
        }}
      >
        <option value="">{t("typeFilter.add")}</option>
        {offered.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select>
      {chosen.map((type) => (
        <button
          key={type.id}
          type="button"
          className="type-chip"
          aria-label={t("typeFilter.remove", { name: type.name })}
          title={t("typeFilter.remove", { name: type.name })}
          onClick={() => remove(selected.filter((id) => id !== type.id))}
        >
          <TypeBadge type={type.id} name={type.name} />
          <span aria-hidden="true">×</span>
        </button>
      ))}
      {chosen.length > 0 && (
        <button type="button" className="type-filter-clear" onClick={() => remove([])}>{t("typeFilter.clear")}</button>
      )}
    </div>
  );
}
