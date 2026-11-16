import type { SlotRef } from "./types";

/**
 * Which Pokémon the editor is open on. The editor remounts (dropping its unapplied draft) only when
 * `editorKey` of this state changes: another slot, or a transfer that put a different Pokémon in the
 * same slot. A language switch refetches data but dispatches nothing here, so unapplied edits survive.
 */
export interface EditorScope {
  selected: SlotRef | null;
  /** Bumped when a transfer replaces the occupant of a slot. */
  transferRevision: number;
}

export type EditorScopeAction =
  | { type: "select"; slot: SlotRef | null }
  | { type: "transferred"; to: SlotRef };

export const initialEditorScope: EditorScope = { selected: null, transferRevision: 0 };

export function editorScopeReducer(state: EditorScope, action: EditorScopeAction): EditorScope {
  switch (action.type) {
    case "select":
      return { ...state, selected: action.slot };
    case "transferred":
      return { selected: action.to, transferRevision: state.transferRevision + 1 };
  }
}

export function editorKey({ selected, transferRevision }: EditorScope): string | null {
  return selected ? `${selected.kind}-${selected.box}-${selected.slot}-${transferRevision}` : null;
}
