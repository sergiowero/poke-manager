import { errorMessage } from "./api";
import { getLanguage, translate, type Language, type Params } from "./i18n";

/**
 * A message on screen (error or notice). Application texts are kept as catalog key + params and
 * translated when drawn, so they follow a language switch. A server error is text already written
 * in the language that was active when it arrived; it is only shown while that language is active.
 */
export type Notice = { key: string; params?: Params } | { text: string; language: Language };

export const keyNotice = (key: string, params?: Params): Notice => ({ key, params });

export const errorNotice = (error: unknown): Notice => ({ text: errorMessage(error), language: getLanguage() });

export function noticeText(notice: Notice | null | undefined, language: Language): string | null {
  if (!notice) return null;
  if ("key" in notice) return translate(language, notice.key, notice.params);
  return notice.language === language ? notice.text : null;
}
