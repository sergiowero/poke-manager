import { normalizeText } from "./search";
import type { ItemSlot } from "./types";

interface LegalItem { id: number; name: string; spriteKey: string; helpUrl?: string | null; description?: string | null }

/**
 * Pending pouch edits keep their item ids and counts when the language changes; only the
 * names and descriptions (which come from the server in the active language) are taken again from the fresh list.
 */
export function relabelSlots<T extends ItemSlot>(slots: T[], legalItems: LegalItem[]): T[] {
  const byId = new Map(legalItems.map((i) => [i.id, i]));
  return slots.map((slot) => {
    const fresh = byId.get(slot.item);
    return fresh ? { ...slot, name: fresh.name, description: fresh.description ?? null } : slot;
  });
}

/** The rows ticked in the active pouch, by item id. */
export type Selection = ReadonlySet<number>;

export type HeaderState = "none" | "some" | "all";

export function toggleSelected(selected: Selection, id: number): Selection {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The header box selects every row, or clears the selection when every row is already ticked. */
export function toggleAll(selected: Selection, items: ItemSlot[]): Selection {
  return headerState(selected, items) === "all" ? new Set() : new Set(items.map((i) => i.item));
}

export function headerState(selected: Selection, items: ItemSlot[]): HeaderState {
  const ticked = items.filter((i) => selected.has(i.item)).length;
  if (ticked === 0) return "none";
  return ticked === items.length ? "all" : "some";
}

/** Drops the ticked rows; the others keep their counts and their order. */
export function removeSelected<T extends ItemSlot>(items: T[], selected: Selection): T[] {
  return items.filter((i) => !selected.has(i.item));
}

/** A selection never names an item that is no longer in the list. */
export function pruneSelection(selected: Selection, items: ItemSlot[]): Selection {
  const present = new Set(items.map((i) => i.item));
  return new Set([...selected].filter((id) => present.has(id)));
}

/** The rows whose name contains the filter, ignoring case and accents; a blank filter keeps them all. Order is untouched. */
export function filterSlots<T extends ItemSlot>(items: T[], filter: string): T[] {
  const query = normalizeText(filter.trim());
  if (query === "") return items;
  return items.filter((i) => normalizeText(i.name).includes(query));
}
