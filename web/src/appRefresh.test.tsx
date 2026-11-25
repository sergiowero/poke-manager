import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { api } from "./api";
import { click, dropOn, fakeContainer, installFakeDom, type FakeNode } from "./fakeDom";
import { I18nContext, makeI18n } from "./I18nProvider";
import type { Meta, Pokedex, PokemonSummary, SaveInfo, SlotRef } from "./types";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const DRAG_TYPE = "application/x-poke-manager-slot";
const slotRef = (n: number): SlotRef => ({ kind: "box", box: 0, slot: n });

const summary = (n: number, name: string, empty = false): PokemonSummary => ({
  loc: slotRef(n), empty, species: empty ? 0 : n + 1, speciesName: name, form: 0, formName: "", nickname: "", isNicknamed: false, level: 10,
  isShiny: false, isEgg: false, gender: 0, heldItem: 0, heldItemName: "", spriteKey: "unknown", itemSpriteKey: null, legal: true, locked: false, types: [],
});

const meta = {
  species: [], types: [], heldItems: [], natures: [], statNames: [], moves: [], balls: [], locations: [], eggLocations: [],
  versions: [], languages: [], maxIv: 31, maxEv: 252, maxEvTotal: 510, maxNicknameLength: 12, maxTrainerNameLength: 12,
} as unknown as Meta;

const info = {
  version: "X", gameName: "Game", generation: 7, trainerName: "Ash", playTime: "1:00", boxCount: 1, boxSlotCount: 30,
  partyCount: 0, currentBox: 0, hasInventory: false, checksumsValid: true, dirty: false, language: "es", dittobaseGame: null,
} as unknown as SaveInfo;

const dexWith = (caught: boolean): Pokedex => ({
  mainDex: "national",
  dexes: [{ id: "national", name: "Nacional", main: true, count: 1 }],
  regions: [],
  entries: [{ species: 4, regionalNumber: 4, name: "Charmander", spriteKey: "unknown", types: [], region: "kanto", regionName: "Kanto", obtain: [], caught }],
  caughtCount: caught ? 1 : 0,
});

const real = { ...api };
let pokedexCaught = false;
let pokedexCalls = 0;
beforeEach(() => {
  pokedexCaught = false;
  pokedexCalls = 0;
  Object.assign(api, {
    status: async () => ({ azaharRunning: false, language: "es" }),
    games: async () => [],
    info: async () => info,
    meta: async () => meta,
    boxes: async () => [{ index: 0, name: "Caja 1", count: 1 }],
    box: async () => ({ index: 0, name: "Caja 1", slots: [summary(0, "Charmander"), summary(1, "", true)] }),
    party: async () => [],
    pokemon: async () => null,
    move: async () => { pokedexCaught = true; },
    pokedex: async () => { pokedexCalls++; return dexWith(pokedexCaught); },
  });
});
afterEach(() => Object.assign(api, real));

const settle = async () => {
  for (let round = 0; round < 3; round++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
};

async function openApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const view = fakeContainer();
  const root = createRoot(view as never);
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <App start={{ saveId: "s1" }} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
  });
  await settle();
  return view;
}

const nav = (view: FakeNode, label: string) => view.querySelectorAll("button").find((b) => b.text === label) as FakeNode;
const goTo = async (view: FakeNode, label: string) => { act(() => click(view, nav(view, label))); await settle(); };

describe("refresco de la app tras editar el save", () => {
  test("AC-2: tras una edición hecha en Cajas, el Pokédex se vuelve a pedir y muestra la especie como capturada", async () => {
    const view = await openApp();
    await goTo(view, "Pokédex");
    expect(pokedexCalls).toBe(1);
    await goTo(view, "Cajas");

    const slots = view.querySelectorAll("button").filter((b) => b.matches("button.slot"));
    await act(async () => { dropOn(slots[1], { [DRAG_TYPE]: JSON.stringify(slotRef(0)) }); });
    await settle();
    await goTo(view, "Pokédex");

    expect(pokedexCalls).toBe(2);
    expect(view.text).toContain("1 capturados");
  });
});
