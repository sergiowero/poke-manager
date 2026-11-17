import es from "./locales/es.json";
import en from "./locales/en.json";

export type Language = "es" | "en";
export const LANGUAGES: Language[] = ["es", "en"];
export const DEFAULT_LANGUAGE: Language = "es";

export type MessageKey = keyof typeof es;
export type Params = Record<string, string | number>;

export const catalogs: Record<Language, Record<string, string>> = { es, en };

export const isLanguage = (value: unknown): value is Language => value === "es" || value === "en";

/** The text for a key in a language, with `{name}` placeholders replaced. An unknown key is returned as it is. */
export function translate(language: Language, key: string, params?: Params): string {
  const text = catalogs[language][key] ?? catalogs[DEFAULT_LANGUAGE][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Splits a text at its `{name}` placeholders so each one can be replaced by a React node. */
export function splitPlaceholders(text: string): (string | { placeholder: string })[] {
  const parts: (string | { placeholder: string })[] = [];
  let last = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ placeholder: match[1] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** Current language for code that runs outside React (the API client); the provider keeps it in sync. */
let current: Language = DEFAULT_LANGUAGE;
export const getLanguage = () => current;
export const setCurrentLanguage = (language: Language) => {
  current = language;
};
export const tr = (key: string, params?: Params) => translate(current, key, params);
