import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { catalogs, splitPlaceholders, translate } from "./i18n";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("text catalog", () => {
  test("es and en have exactly the same keys", () => {
    expect(Object.keys(catalogs.en).sort()).toEqual(Object.keys(catalogs.es).sort());
  });

  test("every key has a non-empty text in both languages", () => {
    for (const language of ["es", "en"] as const)
      for (const [key, text] of Object.entries(catalogs[language])) expect(text.trim(), `${language}:${key}`).not.toBe("");
  });

  test("both translations use the same placeholders", () => {
    for (const key of Object.keys(catalogs.es)) expect(placeholders(catalogs.en[key]), key).toEqual(placeholders(catalogs.es[key]));
  });

  test("every key used by the source exists in the catalog", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) files.push(path);
      }
    };
    walk(import.meta.dir);
    const used = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\bt\(\s*"([\w.-]+)"/g)) used.add(match[1]);
      for (const match of source.matchAll(/(?:label|labelKey):\s*"([\w.-]+\.[\w.-]+)"/g)) used.add(match[1]);
      for (const match of source.matchAll(/"((?:backups\.reason)\.[\w-]+)"/g)) used.add(match[1]);
    }
    expect(used.size).toBeGreaterThan(50);
    for (const key of used) expect(key in catalogs.es, key).toBe(true);
  });
});

describe("translate", () => {
  test("returns the text of the language with its placeholders replaced", () => {
    expect(translate("es", "app.savedBackup", { id: "b1" })).toBe("Partida guardada. Backup previo: b1.");
    expect(translate("en", "app.savedBackup", { id: "b1" })).toBe("Game saved. Previous backup: b1.");
  });

  test("an unknown key comes back as the key and an unknown placeholder stays visible", () => {
    expect(translate("en", "no.such.key")).toBe("no.such.key");
    expect(translate("en", "app.savedBackup", {})).toContain("{id}");
  });

  test("the language selector options are not translated", () => {
    expect(translate("es", "lang.en")).toBe("English");
    expect(translate("en", "lang.es")).toBe("Español");
  });

  test("placeholders can be split out to be replaced by nodes", () => {
    expect(splitPlaceholders("Start with {command}.")).toEqual(["Start with ", { placeholder: "command" }, "."]);
  });
});
