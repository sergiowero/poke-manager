import { ApiError, errorMessage } from "./api";
import { translate, type Language, type Params } from "./i18n";

/**
 * A message on screen (error or notice). Application texts are kept as catalog key + params and
 * translated when drawn, so they follow a language switch. A server error is text the server already
 * wrote; it stays on screen as received (with its actions) until dismissed, whatever the language is.
 */
export type Notice = { key: string; params?: Params } | { text: string };

export const keyNotice = (key: string, params?: Params): Notice => ({ key, params });

/** A client-owned API error keeps its catalog key (so it follows a language switch); a server error keeps its text. */
export const errorNotice = (error: unknown): Notice =>
  error instanceof ApiError && error.key ? keyNotice(error.key, error.params) : { text: errorMessage(error) };

export const reloadedNotice = (): Notice => keyNotice("app.reloaded");

export function noticeText(notice: Notice | null | undefined, language: Language): string | null {
  if (!notice) return null;
  if ("key" in notice) return translate(language, notice.key, notice.params);
  return notice.text;
}

/** What the page says after a successful save: the backup taken first, if there was one. */
export const savedNotice = (backup: { id: string } | null): Notice =>
  backup ? keyNotice("app.savedBackup", { id: backup.id }) : keyNotice("app.saved");
