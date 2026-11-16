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
