import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { setCurrentLanguage } from "./i18n";
import { errorNotice, keyNotice, noticeText } from "./message";

describe("banner messages", () => {
  test("a notice stored as a key is shown in whichever language is active when it is rendered", () => {
    const saved = keyNotice("app.savedBackup", { id: "b1" });
    expect(noticeText(saved, "es")).not.toBe(noticeText(saved, "en"));
    expect(noticeText(saved, "en")).toContain("b1");
  });

  test("a server error is shown only in the language it was written in, so a switch never leaves it stale", () => {
    setCurrentLanguage("es");
    const error = errorNotice(new Error("No se pudo abrir la partida"));
    expect(noticeText(error, "es")).toBe("No se pudo abrir la partida");
    expect(noticeText(error, "en")).toBeNull();
  });

  test("nothing is shown without a message", () => {
    expect(noticeText(null, "en")).toBeNull();
  });

  test("the views keep notices and errors as messages, not as already translated text", () => {
    for (const file of ["App.tsx", "components/OtherViews.tsx", "components/PokemonEditor.tsx"]) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
      expect(source).not.toMatch(/setNotice\(t\(/);
      expect(source).not.toMatch(/setError\(errorMessage\(/);
    }
  });
});
