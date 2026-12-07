import { describe, expect, test } from "bun:test";
import { pokemonSprite } from "./api";
import { DEFAULT_SPRITE_STYLE, SPRITE_STYLES, SPRITE_STYLE_STORAGE_KEY, isSpriteStyle, loadSpriteStyle, saveSpriteStyle } from "./spriteStyle";

const memory = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } };
};

describe("estilo de los sprites", () => {
  test("hay dos estilos, HD y píxel, y HD es el predeterminado", () => {
    expect([...SPRITE_STYLES]).toEqual(["hd", "pixel"]);
    expect(DEFAULT_SPRITE_STYLE).toBe("hd");
  });

  test("sin nada guardado, con un valor desconocido o sin almacenamiento se usa el predeterminado", () => {
    expect(loadSpriteStyle(memory())).toBe("hd");
    expect(loadSpriteStyle(memory({ [SPRITE_STYLE_STORAGE_KEY]: "3d" }))).toBe("hd");
    expect(loadSpriteStyle(null)).toBe("hd");
  });

  test("el estilo guardado es el que se carga la próxima vez", () => {
    const storage = memory();
    saveSpriteStyle("pixel", storage);
    expect(storage.data[SPRITE_STYLE_STORAGE_KEY]).toBe("pixel");
    expect(loadSpriteStyle(storage)).toBe("pixel");
  });

  test("un almacenamiento bloqueado nunca rompe la carga ni el guardado", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadSpriteStyle(blocked)).toBe("hd");
    expect(() => saveSpriteStyle("pixel", blocked)).not.toThrow();
  });

  test("solo los ids conocidos son estilos", () => {
    expect(isSpriteStyle("pixel")).toBe(true);
    expect(isSpriteStyle("gen5")).toBe(false);
  });

  test("la URL HD pide el tipo pokemon-hd con la misma clave", () => {
    expect(pokemonSprite("shiny/aegislash-blade")).toBe("/api/sprites/pokemon/shiny/aegislash-blade.png");
    expect(pokemonSprite("shiny/aegislash-blade", { hd: true })).toBe("/api/sprites/pokemon-hd/shiny/aegislash-blade.png");
  });
});
