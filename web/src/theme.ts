/** The colour themes of the page. The choice belongs to this browser (not to the save), so it lives in localStorage. */
export const THEMES = [
  { id: "vitrina", swatch: ["#e8c268", "#151a2e", "#060810"] },
  { id: "pokeball", swatch: ["#dc2626", "#fee2e2", "#1a1d24"] },
  { id: "pokedex", swatch: ["#2563eb", "#dbeafe", "#facc15"] },
  { id: "ocean", swatch: ["#0d9488", "#ccfbf1", "#13201e"] },
  { id: "leaf", swatch: ["#16a34a", "#dcfce7", "#141e17"] },
  { id: "fire", swatch: ["#ea580c", "#ffedd5", "#1d1916"] },
  { id: "graphite", swatch: ["#1c1917", "#e7e5e4", "#dc2626"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const DEFAULT_THEME: ThemeId = "vitrina";
export const THEME_STORAGE_KEY = "poke-manager.theme";

export const isTheme = (value: unknown): value is ThemeId => THEMES.some((theme) => theme.id === value);

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const defaultStorage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** The remembered theme, or the default when none (or an unknown one) is stored or storage is blocked. */
export function loadTheme(storage: Storage | null = defaultStorage()): ThemeId {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY);
    if (isTheme(stored)) return stored;
  } catch {
    // storage may be blocked
  }
  return DEFAULT_THEME;
}

export function saveTheme(theme: ThemeId, storage: Storage | null = defaultStorage()) {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // storage may be blocked; the theme still applies for this visit
  }
}

/** Puts the theme on the root element, where the stylesheet reads it (`:root[data-theme="…"]`). */
export function applyTheme(theme: ThemeId, root: { setAttribute(name: string, value: string): void } | null = globalThis.document?.documentElement ?? null) {
  root?.setAttribute("data-theme", theme);
}
