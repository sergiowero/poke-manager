import type { ItemSlot } from "./types";

interface LegalItem { id: number; name: string; spriteKey: string; helpUrl?: string | null }

/**
 * Pending pouch edits keep their item ids and counts when the language changes; only the
 * names (which come from the server in the active language) are taken again from the fresh list.
 */
export function relabelSlots<T extends ItemSlot>(slots: T[], legalItems: LegalItem[]): T[] {
  const byId = new Map(legalItems.map((i) => [i.id, i]));
  return slots.map((slot) => {
    const fresh = byId.get(slot.item);
    return fresh ? { ...slot, name: fresh.name } : slot;
  });
}
