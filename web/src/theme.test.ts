import { describe, expect, test } from "bun:test";
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY, applyTheme, isTheme, loadTheme, saveTheme } from "./theme";

const memory = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } };
};

describe("colour themes", () => {
  test("there are seven themes and Vitrina is the default", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(["vitrina", "pokeball", "pokedex", "ocean", "leaf", "fire", "graphite"]);
    expect(DEFAULT_THEME).toBe("vitrina");
  });

  test("with nothing stored, or an unknown value, the default theme is used", () => {
    expect(loadTheme(memory())).toBe("vitrina");
    expect(loadTheme(memory({ [THEME_STORAGE_KEY]: "purple" }))).toBe("vitrina");
    expect(loadTheme(null)).toBe("vitrina");
  });

  test("a theme saved before Vitrina existed is still the one loaded", () => {
    expect(loadTheme(memory({ [THEME_STORAGE_KEY]: "pokeball" }))).toBe("pokeball");
  });

  test("a saved theme is the one loaded next time", () => {
    const storage = memory();
    saveTheme("ocean", storage);
    expect(storage.data[THEME_STORAGE_KEY]).toBe("ocean");
    expect(loadTheme(storage)).toBe("ocean");
  });

  test("blocked storage never breaks loading or saving", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadTheme(blocked)).toBe("vitrina");
    expect(() => saveTheme("fire", blocked)).not.toThrow();
  });

  test("applying a theme marks the root element for the stylesheet", () => {
    const attributes: Record<string, string> = {};
    applyTheme("graphite", { setAttribute: (name, value) => { attributes[name] = value; } });
    expect(attributes["data-theme"]).toBe("graphite");
  });

  test("only known ids are themes", () => {
    expect(isTheme("leaf")).toBe(true);
    expect(isTheme("dark")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });
});
