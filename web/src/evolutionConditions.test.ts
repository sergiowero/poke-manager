import { describe, expect, test } from "bun:test";
import { catalogs, translate } from "./i18n";
import type { MessageKey, Params } from "./i18n";
import { conditionText } from "./evolutionConditions";

const tIn = (language: "es" | "en") => (key: MessageKey, params?: Params) => translate(language, key, params);

describe("evolution condition text", () => {
  test("AC-7: an item reads «Usar Piedra Agua» in Spanish and «Use Water Stone» in English", () => {
    const water = { kind: "useItem", level: null, detail: "Piedra Agua" };
    expect(conditionText(water, tIn("es"))).toBe("Usar Piedra Agua");
    expect(conditionText({ ...water, detail: "Water Stone" }, tIn("en"))).toBe("Use Water Stone");
  });

  test("AC-7: friendship by day reads «Amistad alta de día» / «High friendship during the day»", () => {
    const friendship = { kind: "friendshipDay", level: null, detail: null };
    expect(conditionText(friendship, tIn("es"))).toBe("Amistad alta de día");
    expect(conditionText(friendship, tIn("en"))).toBe("High friendship during the day");
  });

  test("AC-8: a level reads «Nv. 16» / «Lv. 16»", () => {
    const level = { kind: "level", level: 16, detail: null };
    expect(conditionText(level, tIn("es"))).toBe("Nv. 16");
    expect(conditionText(level, tIn("en"))).toBe("Lv. 16");
  });

  test("a kind that also has a level adds it after the text", () => {
    expect(conditionText({ kind: "inverted", level: 30, detail: null }, tIn("en"))).toBe("Level up holding the console upside down · Lv. 30");
  });

  test("AC-9: a kind without a specific text shows the generic one and nothing fails", () => {
    const unknown = { kind: "somethingNew", level: null, detail: null };
    expect(conditionText(unknown, tIn("es"))).toBe("Condición especial");
    expect(conditionText(unknown, tIn("en"))).toBe("Special condition");
    expect(conditionText({ kind: "special", level: null, detail: null }, tIn("en"))).toBe("Special condition");
  });

  test("AC-11: every evolution key exists in both languages", () => {
    const keys = Object.keys(catalogs.es).filter((key) => key.startsWith("pokedex.evolution."));
    expect(keys.length).toBeGreaterThan(30);
    expect(Object.keys(catalogs.en).filter((key) => key.startsWith("pokedex.evolution."))).toEqual(keys);
  });
});
