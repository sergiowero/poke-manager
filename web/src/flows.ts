import type { QueryClient } from "@tanstack/react-query";
import type { MessageKey } from "./i18n";
import { errorNotice, keyNotice, savedNotice, type Notice } from "./message";

/** What the page shows after trying to save: the confirmation, or the error with the option to force. */
export interface SaveOutcome {
  notice: Notice | null;
  error: Notice | null;
  canForce: boolean;
}

export async function saveFlow(write: () => Promise<{ backup: { id: string } | null }>): Promise<SaveOutcome> {
  try {
    const result = await write();
    return { notice: savedNotice(result.backup), error: null, canForce: false };
  } catch (e) {
    return { notice: null, error: errorNotice(e), canForce: true };
  }
}

/** What the backups screen shows after an action: the confirmation, if there is one, or the error. */
export interface BackupOutcome {
  ok: boolean;
  notice: Notice | null;
  error: Notice | null;
}

export async function backupFlow(action: () => Promise<unknown>, done?: MessageKey): Promise<BackupOutcome> {
  try {
    await action();
    return { ok: true, notice: done ? keyNotice(done) : null, error: null };
  } catch (e) {
    return { ok: false, notice: null, error: errorNotice(e) };
  }
}

/** The name an imported backup gets: the one typed, or else the file's name without its .zip extension. */
export function importLabel(typed: string, fileName: string): string {
  const name = typed.trim();
  if (name) return name;
  const file = fileName.trim();
  return file.toLowerCase().endsWith(".zip") ? file.slice(0, -4).trim() : file;
}

/** The banners a screen is showing. */
export interface Messages {
  error: Notice | null;
  notice: Notice | null;
  canForce: boolean;
}

export type MessagesAction =
  | { type: "clear" }
  | { type: "dismissNotice" }
  | { type: "dismissError" }
  | { type: "error"; error: Notice }
  | { type: "notice"; notice: Notice }
  | { type: "saved"; outcome: SaveOutcome }
  | { type: "backedUp"; outcome: BackupOutcome };

export const noMessages: Messages = { error: null, notice: null, canForce: false };

export function messagesReducer(state: Messages, action: MessagesAction): Messages {
  switch (action.type) {
    case "clear":
      return noMessages;
    case "dismissNotice":
      return { ...state, notice: null };
    case "dismissError":
      return { ...state, error: null };
    case "error":
      return { ...state, error: action.error };
    case "notice":
      return { ...state, notice: action.notice };
    case "saved":
      return { notice: action.outcome.notice, error: action.outcome.error, canForce: action.outcome.canForce };
    case "backedUp":
      return { notice: action.outcome.notice, error: action.outcome.error, canForce: false };
  }
}

type Dispatch = (action: MessagesAction) => void;

/** Saves and shows the result in the banners; what App's Save buttons run. */
export async function runSave(write: () => Promise<{ backup: { id: string } | null }>, dispatch: Dispatch): Promise<SaveOutcome> {
  dispatch({ type: "clear" });
  const outcome = await saveFlow(write);
  dispatch({ type: "saved", outcome });
  return outcome;
}

/** Runs a backups action and shows the result in the banners; what the Backups screen's buttons run. */
export async function runBackup(action: () => Promise<unknown>, done: MessageKey | undefined, dispatch: Dispatch): Promise<BackupOutcome> {
  dispatch({ type: "clear" });
  const outcome = await backupFlow(action, done);
  dispatch({ type: "backedUp", outcome });
  return outcome;
}

/** The queries derived from the open save: every edit of the save invalidates them so the views show its new state. */
export const SAVE_QUERY_KEYS = ["info", "boxes", "box", "party", "matchup", "pokemon", "legality", "trainer", "inventory", "pokedex"] as const;

/** Refreshes everything derived from the open save after an edit. */
export function refreshSave(client: Pick<QueryClient, "invalidateQueries">, saveId: string | null | undefined): void {
  for (const key of SAVE_QUERY_KEYS)
    void client.invalidateQueries({ queryKey: [key, saveId] });
  void client.invalidateQueries({ queryKey: ["games"] });
}
