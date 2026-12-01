import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { translate } from "../i18n";
import type { Matchup, MatchupEntry } from "../types";
import { BattleDetail } from "./BattleDetail";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
});

const t = (key: string, params?: Record<string, string | number>) => translate("es", key, params);

const entry = (slot: number, speciesName: string, formName: string, nickname: string): MatchupEntry =>
  ({
    slot, species: 25, speciesName, form: formName ? 1 : 0, formName, nickname, spriteKey: "unknown", level: 50,
    stats: [1, 1, 1, 1, 1, 1], types: [], bestMove: null, offenseScore: 1, defenseFactor: 1, score: 1, tier: "neutral",
  }) as MatchupEntry;

const data = {
  target: {
    species: 37, speciesName: "Vulpix", form: 1, formName: "Alola", spriteKey: "unknown", level: 50, types: [],
    baseStats: [1, 1, 1, 1, 1, 1], statRanges: Array.from({ length: 6 }, () => ({ min: 1, max: 2 })),
    forms: [{ form: 0, name: "Normal" }, { form: 1, name: "Alola" }], family: [], defenses: [],
  },
  ranking: [entry(0, "Pikachu", "", "Rayito"), entry(1, "Raichu", "Alola", "")],
} as unknown as Matchup;

const mount = () => {
  const written: string[] = [];
  Object.defineProperty(globalThis, "navigator", {
    value: { clipboard: { writeText: async (text: string) => { written.push(text); } } }, configurable: true, writable: true,
  });
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => root.render(<BattleDetail data={data} statNames={[]} level={50} onLevelChange={() => {}} onSelect={() => {}} gameId="g1" t={t} />));
  const copyButtons = () => container.querySelectorAll("button").filter((b) => b.matches("button.copy-name"));
  return { container, written, copyButtons };
};

const press = async (view: ReturnType<typeof mount>, button: FakeNode) => {
  act(() => click(view.container, button));
  await act(async () => { await Promise.resolve(); });
};

describe("Combate: copiar el nombre", () => {
  test("hay un botón junto a la especie buscada y otro en cada fila del ranking", () => {
    const view = mount();
    expect(view.copyButtons().map((b) => b.getAttribute("aria-label"))).toEqual([
      "Copiar el nombre de Vulpix · Alola",
      "Copiar el nombre de Pikachu",
      "Copiar el nombre de Raichu · Alola",
    ]);
  });

  test("el botón de la especie buscada copia 'Especie · Forma' y pasa al estado copiado", async () => {
    const view = mount();
    const [target] = view.copyButtons();

    await press(view, target);

    expect(view.written).toEqual(["Vulpix · Alola"]);
    expect(target.getAttribute("data-state")).toBe("copied");
  });

  test("el botón de una fila copia la especie y no el mote", async () => {
    const view = mount();

    await press(view, view.copyButtons()[1]);
    await press(view, view.copyButtons()[2]);

    expect(view.written).toEqual(["Pikachu", "Raichu · Alola"]);
  });
});
