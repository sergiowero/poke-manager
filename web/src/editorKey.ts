import type { SlotRef } from "./types";

/**
 * Identity of what the Pokémon editor is editing. The editor remounts (dropping its unapplied
 * draft) only when this changes: another slot, or a transfer that put a different Pokémon in the
 * same slot. A language switch refetches data but leaves it alone, so unapplied edits survive.
 */
export function editorKey(loc: SlotRef, transferRevision: number): string {
  return `${loc.kind}-${loc.box}-${loc.slot}-${transferRevision}`;
}
