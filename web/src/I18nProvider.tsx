import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "./api";
import {
  DEFAULT_LANGUAGE, LANGUAGES, isLanguage, setCurrentLanguage, splitPlaceholders, translate,
  type Language, type MessageKey, type Params,
} from "./i18n";

const STORAGE_KEY = "poke-manager.language";

interface I18n {
  language: Language;
  /** The text for a key in the active language. */
  t: (key: MessageKey, params?: Params) => string;
  /** Like `t`, but `{name}` placeholders may be replaced by React nodes. */
  rich: (key: MessageKey, nodes: Record<string, ReactNode>) => ReactNode;
  /** Locale tag for dates and numbers. */
  locale: string;
  setLanguage: (language: Language) => Promise<void>;
}

const I18nContext = createContext<I18n | null>(null);

function remembered(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // storage may be blocked; the server value still wins once it arrives
  }
  return DEFAULT_LANGUAGE;
}

/**
 * Keeps the active language. The server owns it (it also names moves, items and errors), so the page follows
 * `/api/status` and changing it calls `PUT /api/language`, then reloads every query in the new language.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const status = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 10_000 });
  const [language, setLanguageState] = useState<Language>(remembered);

  const serverLanguage = status.data?.language;
  useEffect(() => {
    if (isLanguage(serverLanguage)) setLanguageState(serverLanguage);
  }, [serverLanguage]);

  setCurrentLanguage(language);
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  const setLanguage = useCallback(async (next: Language) => {
    await api.setLanguage(next);
    setCurrentLanguage(next);
    setLanguageState(next);
    client.setQueryData(["status"], (old: unknown) => (old ? { ...(old as object), language: next } : old));
    // Names, errors and texts coming from the server are in the old language: load them again.
    await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "status" });
  }, [client]);

  const value = useMemo<I18n>(() => ({
    language,
    locale: language,
    t: (key, params) => translate(language, key, params),
    rich: (key, nodes) =>
      splitPlaceholders(translate(language, key)).map((part, index) =>
        typeof part === "string" ? part : <span key={index}>{nodes[part.placeholder]}</span>),
    setLanguage,
  }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}

export const useT = () => useI18n().t;

/** Español / English switch shown in the header. */
export function LanguageSelect() {
  const { language, setLanguage, t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  return (
    <label className="language-select" title={error ?? undefined}>
      <span className="visually-hidden">{t("lang.label")}</span>
      <select
        value={language}
        aria-label={t("lang.label")}
        onChange={(event) => {
          setError(null);
          setLanguage(event.target.value as Language).catch((e) => setError(`${t("lang.failed")} ${errorMessage(e)}`));
        }}
      >
        {LANGUAGES.map((code) => <option key={code} value={code}>{t(`lang.${code}` as MessageKey)}</option>)}
      </select>
      {error && <span className="language-error" role="alert">{error}</span>}
    </label>
  );
}
