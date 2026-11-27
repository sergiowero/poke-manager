import { useEffect, useRef, useState } from "react";
import { useT } from "../I18nProvider";
import type { NamedOption } from "../types";
import { TypeBadge } from "./common";
import { Icon } from "./Icon";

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
  const root = useRef<HTMLDivElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const refocus = useRef(false);
  const offered = types.filter((type) => !selected.includes(type.id));
  // The control that was pressed (a removed chip, the clear button, the Add button) leaves the page or gets disabled:
  // keep the keyboard on the filter by moving focus to its selector, or to a chip when no type is left to offer.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (offered.length > 0) select.current?.focus();
    else (root.current?.querySelector("button.type-chip") as HTMLElement | null)?.focus();
  }, [selected]);
  const remove = (next: number[]) => { refocus.current = true; onChange(next); };
  // Moving through the selector (arrow keys on a closed one change its value) only previews a type: it joins the
  // filter on an explicit action, Enter on the selector or the Add button.
  const [pending, setPending] = useState("");
  const pendingId = offered.some((type) => String(type.id) === pending) ? Number(pending) : null;
  const add = () => {
    if (pendingId === null) return;
    setPending("");
    refocus.current = true;
    onChange([...selected, pendingId]);
  };
  const chosen = selected.map((id) => types.find((type) => type.id === id)).filter((type): type is NamedOption => !!type);

  return (
    <div ref={root} className={className ? `type-filter ${className}` : "type-filter"}>
      <select
        ref={select}
        className="type-filter-select"
        aria-label={t("typeFilter.add")}
        value={pendingId === null ? "" : String(pendingId)}
        disabled={offered.length === 0}
        onChange={(event) => setPending(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && pendingId !== null) { event.preventDefault(); add(); }
        }}
      >
        <option value="">{t("typeFilter.add")}</option>
        {offered.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select>
      <button type="button" className="type-filter-add" disabled={pendingId === null} onClick={add}><Icon name="plus" size={14} />{t("typeFilter.addButton")}</button>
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
        <button type="button" className="type-filter-clear" onClick={() => remove([])}><Icon name="x" size={14} />{t("typeFilter.clear")}</button>
      )}
    </div>
  );
}
