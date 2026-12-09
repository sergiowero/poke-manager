import { useSyncExternalStore } from "react";

/**
 * How Pokémon are drawn in lists and boxes: the HD render (Pokémon HOME) or the classic pixel sprite (Gen 5).
 * Large portraits (a species page, the battle target, the editor header) follow it too. The choice belongs to this
 * browser, like the colour theme, so it lives in localStorage.
 */
export const SPRITE_STYLES = ["hd", "pixel"] as const;
export type SpriteStyle = (typeof SPRITE_STYLES)[number];
export const DEFAULT_SPRITE_STYLE: SpriteStyle = "hd";
export const SPRITE_STYLE_STORAGE_KEY = "poke-manager.sprites";

export const isSpriteStyle = (value: unknown): value is SpriteStyle => SPRITE_STYLES.some((style) => style === value);

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const defaultStorage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** The remembered style, or the default when none (or an unknown one) is stored or storage is blocked. */
export function loadSpriteStyle(storage: Storage | null = defaultStorage()): SpriteStyle {
  try {
    const stored = storage?.getItem(SPRITE_STYLE_STORAGE_KEY);
    if (isSpriteStyle(stored)) return stored;
  } catch {
    // storage may be blocked
  }
  return DEFAULT_SPRITE_STYLE;
}

export function saveSpriteStyle(style: SpriteStyle, storage: Storage | null = defaultStorage()) {
  try {
    storage?.setItem(SPRITE_STYLE_STORAGE_KEY, style);
  } catch {
    // storage may be blocked; the style still applies for this visit
  }
}

let current: SpriteStyle = loadSpriteStyle();
const listeners = new Set<() => void>();

/** Changes the style for the whole page at once and remembers it. */
export function setSpriteStyle(style: SpriteStyle, storage: Storage | null = defaultStorage()) {
  current = style;
  saveSpriteStyle(style, storage);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => current;

/** The active style; components using it redraw when it changes. */
export const useSpriteStyle = (): SpriteStyle => useSyncExternalStore(subscribe, snapshot, snapshot);
