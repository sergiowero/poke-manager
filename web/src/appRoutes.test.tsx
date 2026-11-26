import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { api } from "./api";
import { click, fakeContainer, installFakeDom, type FakeNode } from "./fakeDom";
import { I18nContext, makeI18n } from "./I18nProvider";
import type { Meta, Pokedex, SaveInfo } from "./types";
import { memoryRouter, RouterContext } from "./useRoute";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const meta = {
  species: [], types: [], heldItems: [], natures: [], statNames: [], moves: [], balls: [], locations: [], eggLocations: [],
  versions: [], languages: [], maxIv: 31, maxEv: 252, maxEvTotal: 510, maxNicknameLength: 12, maxTrainerNameLength: 12,
} as unknown as Meta;

let hasInventory = false;
const info = () => ({
  version: "X", gameName: "Game", generation: 7, trainerName: "Ash", playTime: "1:00", boxCount: 1, boxSlotCount: 30,
  partyCount: 0, currentBox: 0, hasInventory, checksumsValid: true, dirty: false, language: "es", dittobaseGame: null,
}) as unknown as SaveInfo;

const dex: Pokedex = {
  mainDex: "national",
  dexes: [{ id: "national", name: "Nacional", main: true, count: 2 }],
  regions: [],
  entries: [
    { species: 4, regionalNumber: 4, name: "Charmander", spriteKey: "unknown", types: [], region: "kanto", regionName: "Kanto", obtain: [], caught: false },
    { species: 25, regionalNumber: 25, name: "Pikachu", spriteKey: "unknown", types: [], region: "kanto", regionName: "Kanto", obtain: [], caught: false },
  ],
  caughtCount: 0,
};

const real = { ...api };
beforeEach(() => {
  hasInventory = false;
  Object.assign(api, {
    status: async () => ({ azaharRunning: false, azaharFound: true, language: "es" }),
    games: async () => [{ game: { id: "g1", gameName: "Game", trainerName: "Ash", playTime: "1:00", generation: 7, valid: true, savePath: "/x", lastModified: "2020-01-01" }, open: false, dirty: false, backups: 0 }],
    open: async () => ({ id: "s1", info: info() }),
    info: async () => info(),
    meta: async () => meta,
    boxes: async () => [{ index: 0, name: "Caja 1", count: 0 }],
    box: async () => ({ index: 0, name: "Caja 1", slots: [] }),
    party: async () => [],
    pokedex: async () => dex,
    pokedexDetail: async () => new Promise(() => {}),
    matchup: async () => null,
  });
});
afterEach(() => Object.assign(api, real));

const settle = async () => {
  for (let round = 0; round < 3; round++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
};

async function mountApp(path: string, saveId: string | null) {
  const router = memoryRouter(path);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const view = fakeContainer();
  const root = createRoot(view as never);
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <RouterContext.Provider value={router}>
            <App start={{ saveId }} />
          </RouterContext.Provider>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
  });
  await settle();
  return { view, router };
}

const button = (view: FakeNode, label: string) => view.querySelectorAll("button").find((b) => b.text === label) as FakeNode;
const press = async (view: FakeNode, label: string) => { act(() => click(view, button(view, label))); await settle(); };
const shows = (view: FakeNode, selector: string) => view.querySelector(selector) !== null;
const goBack = async (router: ReturnType<typeof memoryRouter>) => { act(() => router.back()); await settle(); };

describe("rutas de las vistas de la app", () => {
  test("AC-3: la pestaña Pokédex navega a /pokedex y el botón Atrás del navegador devuelve a /boxes mostrando las cajas", async () => {
    const { view, router } = await mountApp("/boxes", "s1");
    expect(shows(view, "div.boxes-layout")).toBe(true);

    await press(view, "Pokédex");
    expect(router.path()).toBe("/pokedex");
    expect(shows(view, "section.pokedex")).toBe(true);
    expect(shows(view, "div.boxes-layout")).toBe(false);

    await goBack(router);
    expect(router.path()).toBe("/boxes");
    expect(shows(view, "div.boxes-layout")).toBe(true);
  });

  test("AC-10: pulsar la pestaña ya activa no añade entradas al historial", async () => {
    const { view, router } = await mountApp("/pokedex/25", "s1");
    expect(router.path()).toBe("/pokedex/25");
    expect(shows(view, "section.pokedex")).toBe(true);
    expect(shows(view, "div.boxes-layout")).toBe(false);
    await press(view, "Pokédex");
    expect(router.path()).toBe("/pokedex/25");
    expect(router.entries).toEqual(["/pokedex/25"]);
    expect(shows(view, "section.pokedex")).toBe(true);
  });

  test("AC-10: pulsar la pestaña Pokédex estando en /pokedex deja la vista Pokédex y no añade entradas", async () => {
    const { view, router } = await mountApp("/pokedex", "s1");
    expect(shows(view, "section.pokedex")).toBe(true);
    await press(view, "Pokédex");
    expect(router.entries).toEqual(["/pokedex"]);
    expect(shows(view, "section.pokedex")).toBe(true);
    expect(shows(view, "div.boxes-layout")).toBe(false);
  });

  test("AC-6: sin partida abierta en /battle, abrir una partida muestra el combate y la URL sigue siendo /battle", async () => {
    const { view, router } = await mountApp("/battle", null);
    expect(shows(view, "div.game-list") || view.text.includes("Abrir")).toBe(true);
    await press(view, "Abrir");
    expect(shows(view, "div.battle-layout")).toBe(true);
    expect(router.path()).toBe("/battle");
    expect(router.entries).toEqual(["/battle"]);
  });

  test("AC-7: sin partida abierta en /, abrir una partida lleva a /boxes y muestra las cajas", async () => {
    const { view, router } = await mountApp("/", null);
    await press(view, "Abrir");
    expect(router.path()).toBe("/boxes");
    expect(shows(view, "div.boxes-layout")).toBe(true);
    expect(router.entries).toEqual(["/boxes"]);
  });

  test("AC-8: cerrar la partida con la ficha del juego lleva a / y muestra la lista de partidas", async () => {
    const { view, router } = await mountApp("/pokedex", "s1");
    await press(view, "Game · Ash ▾");
    expect(router.path()).toBe("/");
    expect(view.text).toContain("Abrir");
    expect(shows(view, "nav.views")).toBe(false);
  });

  test("AC-9: /inventory en una partida sin mochila muestra las cajas y sustituye la URL por /boxes sin entrada nueva", async () => {
    const { view, router } = await mountApp("/inventory", "s1");
    expect(shows(view, "div.boxes-layout")).toBe(true);
    expect(router.path()).toBe("/boxes");
    expect(router.entries).toEqual(["/boxes"]);
  });

  test("una ruta desconocida con partida abierta se sustituye por /boxes sin añadir entrada", async () => {
    const { router } = await mountApp("/pokedex/abc", "s1");
    expect(router.entries).toEqual(["/boxes"]);
  });

  test("AC-6: una pestaña nueva en /pokedex/25?game=g1 abre g1 sin recargar y muestra la entrada de la especie 25", async () => {
    const calls: [string, boolean | undefined][] = [];
    Object.assign(api, { open: async (id: string, reload?: boolean) => { calls.push([id, reload]); return { id, info: info() }; } });
    const detailCalls: [string, number][] = [];
    Object.assign(api, { pokedexDetail: async (id: string, species: number) => { detailCalls.push([id, species]); return new Promise(() => {}); } });
    const { view, router } = await mountApp("/pokedex/25?game=g1", null);
    expect(calls).toEqual([["g1", false]]);
    expect(shows(view, "section.pokedex")).toBe(true);
    expect(detailCalls).toContainEqual(["g1", 25]);
    expect(router.path()).toBe("/pokedex/25");
  });

  test("AC-7: tras abrir la partida del parámetro la URL queda en /pokedex/25 sin el parámetro y sin entradas nuevas", async () => {
    const { router } = await mountApp("/pokedex/25?game=g1", null);
    expect(router.path()).toBe("/pokedex/25");
    expect(router.search()).toBe("");
    expect(router.entries).toEqual(["/pokedex/25"]);
  });

  test("AC-8: si la partida del parámetro no existe se muestra la lista de partidas con el error de apertura", async () => {
    Object.assign(api, { open: async () => { throw new Error("No existe la partida X"); } });
    const { view, router } = await mountApp("/pokedex/25?game=X", null);
    expect(view.text).toContain("Abrir");
    expect(view.text).toContain("No existe la partida X");
    expect(shows(view, "nav.views")).toBe(false);
    expect(router.search()).toBe("");
  });

  test("AC-9: sin parámetro game no se abre ninguna partida y se muestra la lista", async () => {
    let opened = 0;
    Object.assign(api, { open: async () => { opened++; return { id: "s1", info: info() }; } });
    const { view } = await mountApp("/pokedex/25", null);
    expect(opened).toBe(0);
    expect(view.text).toContain("Abrir");
    expect(shows(view, "nav.views")).toBe(false);
  });
});
