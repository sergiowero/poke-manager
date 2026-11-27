import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PokemonEditor } from "./components/PokemonEditor";
import { api } from "./api";
import { click, dropOn, fakeContainer, installFakeDom, typeInto, type FakeNode } from "./fakeDom";
import { I18nContext, makeI18n } from "./I18nProvider";
import type { Meta, PokemonDetail, PokemonEdit, PokemonSummary, SaveInfo, SlotRef } from "./types";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const DRAG_TYPE = "application/x-poke-manager-slot";
const slotRef = (n: number): SlotRef => ({ kind: "box", box: 0, slot: n });

const summary = (n: number, name: string, empty = false): PokemonSummary => ({
  loc: slotRef(n), empty, species: empty ? 0 : n + 1, speciesName: name, form: 0, formName: "", nickname: "", isNicknamed: false, level: 10,
  isShiny: false, isEgg: false, gender: 0, heldItem: 0, heldItemName: "", spriteKey: "unknown", itemSpriteKey: null, legal: true, locked: false, types: [],
});

const detail = (n: number, name: string): PokemonDetail => ({
  summary: summary(n, name), exp: 0, nature: 0, natureName: "", ability: 0, abilityName: "", abilityIndex: 0,
  ivs: [1, 2], evs: [0, 0], stats: [10, 10], baseStats: [50, 50], types: [],
  moves: [], relearnMoves: [], otName: "ASH", otGender: 0, tid: 1, sid: 2, ball: 0, ballName: "", metLocation: 0, metLocationName: "",
  metLevel: 5, metDate: null, eggLocation: 0, friendship: 70, language: 0, version: 0, versionName: "", pid: "0", encryptionConstant: "0",
  fateful: false, options: { forms: [], abilities: [], genders: [] }, legality: { valid: true, report: "", encounter: null },
  helpUrl: "", abilityHelpUrl: null, itemHelpUrl: null, family: [], learnset: { levelUp: [], machines: [] },
} as unknown as PokemonDetail);

const meta = {
  species: [], types: [], heldItems: [], natures: [], statNames: ["PS", "Ataque"], moves: [], balls: [], locations: [], eggLocations: [],
  versions: [], languages: [], maxIv: 31, maxEv: 252, maxEvTotal: 510, maxNicknameLength: 12, maxTrainerNameLength: 12,
} as unknown as Meta;

const info = {
  version: "X", gameName: "Game", generation: 7, trainerName: "Ash", playTime: "1:00", boxCount: 1, boxSlotCount: 30,
  partyCount: 0, currentBox: 0, hasInventory: false, checksumsValid: true, dirty: false, language: "es", dittobaseGame: null,
} as unknown as SaveInfo;

const slots = [summary(0, "Charmander"), summary(1, "Squirtle"), summary(2, "", true), summary(3, "", true)];
const details = new Map<number, PokemonDetail | null>([[0, detail(0, "Charmander")], [1, detail(1, "Squirtle")], [2, null], [3, null]]);

const real = { ...api };
const updates: PokemonEdit[] = [];
beforeEach(() => {
  updates.length = 0;
  Object.assign(api, {
    status: async () => ({ azaharRunning: false, language: "es" }),
    games: async () => [],
    info: async () => info,
    meta: async () => meta,
    boxes: async () => [{ index: 0, name: "Caja 1", count: 2 }],
    box: async () => ({ index: 0, name: "Caja 1", slots }),
    party: async () => [],
    pokemon: async (_id: string, loc: SlotRef) => details.get(loc.slot) ?? null,
    move: async () => {},
    update: async (_id: string, _loc: SlotRef, edit: PokemonEdit) => { updates.push(edit); return details.get(0); },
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

const boxSlot = (view: FakeNode, n: number) => view.querySelectorAll("button").filter((b) => b.matches("button.slot"))[n];
const selectSlot = async (view: FakeNode, n: number) => { act(() => click(view, boxSlot(view, n))); await settle(); };
const tabs = (view: FakeNode) => view.querySelectorAll("button").filter((b) => b.getAttribute("role") === "tab");
const activeTab = (view: FakeNode) => tabs(view).filter((b) => b.getAttribute("aria-selected") === "true").map((b) => b.text);
const openTab = (view: FakeNode, label: string) => act(() => click(view, tabs(view).find((b) => b.text === label) as FakeNode));
const applyButtons = (view: FakeNode) => view.querySelectorAll("button").filter((b) => b.text === "Aplicar cambios");
const editEv = (view: FakeNode) => act(() => typeInto(view.querySelector("input") as FakeNode, "40"));

describe("pestaña activa del editor al cambiar de Pokémon", () => {
  test("al abrir el primer Pokémon la pestaña activa es Principal", async () => {
    const view = await openApp();
    expect(tabs(view)).toHaveLength(0);

    await selectSlot(view, 0);

    expect(activeTab(view)).toEqual(["Principal"]);
    expect(view.querySelector("div.move-list")).toBeNull();
  });

  test("el editor muestra la pestaña que recibe del App y avisa de los cambios de pestaña", async () => {
    const changes: string[] = [];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const view = fakeContainer();
    const root = createRoot(view as never);
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nContext.Provider value={makeI18n("es", async () => {})}>
            <PokemonEditor saveId="s1" meta={meta} loc={slotRef(0)} tab="moves" onTabChange={(t) => changes.push(t)} onChanged={() => {}} />
          </I18nContext.Provider>
        </QueryClientProvider>,
      );
    });
    await settle();

    expect(activeTab(view)).toEqual(["Movimientos"]);
    act(() => click(view, tabs(view).find((b) => b.text === "Origen") as FakeNode));
    expect(changes).toEqual(["origin"]);
    expect(activeTab(view)).toEqual(["Movimientos"]);
  });

  test("con Movimientos activa, seleccionar otro Pokémon muestra el nuevo con Movimientos activa y su contenido", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Movimientos");
    expect(view.querySelector("h2")?.text).toContain("Charmander");

    await selectSlot(view, 1);

    expect(view.querySelector("h2")?.text).toContain("Squirtle");
    expect(activeTab(view)).toEqual(["Movimientos"]);
    expect(view.querySelector("div.move-list")).not.toBeNull();
  });

  test("con Estadísticas activa y un borrador, seleccionar otro Pokémon descarta el borrador y conserva la pestaña", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Estadísticas");
    editEv(view);
    expect(applyButtons(view).every((b) => b.getAttribute("disabled") === null)).toBe(true);
    expect(view.text).toContain("Hay cambios sin aplicar");

    await selectSlot(view, 1);

    expect(activeTab(view)).toEqual(["Estadísticas"]);
    expect(applyButtons(view)).toHaveLength(2);
    expect(applyButtons(view).every((b) => b.getAttribute("disabled") !== null)).toBe(true);
    expect(view.text).not.toContain("Hay cambios sin aplicar");
  });

  test("con Origen activa, pasar por un hueco vacío y abrir otro Pokémon conserva Origen", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Origen");

    await selectSlot(view, 2);
    expect(view.text).toContain("Hueco vacío");
    await selectSlot(view, 1);

    expect(view.querySelector("h2")?.text).toContain("Squirtle");
    expect(activeTab(view)).toEqual(["Origen"]);
  });

  test("con Movimientos activa, una transferencia lleva el editor al destino con Movimientos", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Movimientos");
    details.set(2, detail(2, "Charmander"));

    await act(async () => { dropOn(boxSlot(view, 2), { [DRAG_TYPE]: JSON.stringify(slotRef(0)) }); });
    await settle();

    expect(view.querySelector("h2")?.text).toContain("Charmander");
    expect(activeTab(view)).toEqual(["Movimientos"]);
    details.set(2, null);
  });
});

describe("botón Aplicar cambios superior", () => {
  const topBar = (view: FakeNode) => view.querySelector("div.editor-tabbar") as FakeNode;
  const footer = (view: FakeNode) => view.querySelector("footer.editor-actions") as FakeNode;
  const applyIn = (node: FakeNode) => node.querySelectorAll("button").find((b) => b.text === "Aplicar cambios") as FakeNode;
  const disabled = (b: FakeNode) => b.getAttribute("disabled") !== null;

  test("sin borrador hay un botón Aplicar arriba y otro en el pie, ambos deshabilitados", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    expect(disabled(applyIn(topBar(view)))).toBe(true);
    expect(disabled(applyIn(footer(view)))).toBe(true);
  });

  test("con un borrador, pulsar el botón superior llama a api.update con el borrador y deshabilita ambos botones", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Estadísticas");
    editEv(view);
    expect(disabled(applyIn(topBar(view)))).toBe(false);
    expect(disabled(applyIn(footer(view)))).toBe(false);

    await act(async () => { click(view, applyIn(topBar(view))); });
    await settle();

    expect(updates).toEqual([{ ivs: [31, 2] }]);
    expect(disabled(applyIn(topBar(view)))).toBe(true);
    expect(disabled(applyIn(footer(view)))).toBe(true);
  });

  test("con una operación en curso ambos botones están deshabilitados", async () => {
    const view = await openApp();
    await selectSlot(view, 0);
    openTab(view, "Estadísticas");
    editEv(view);
    let release = () => {};
    api.update = (() => new Promise((resolve) => { release = () => resolve(details.get(0)); })) as typeof api.update;

    await act(async () => { click(view, applyIn(topBar(view))); });

    expect(disabled(applyIn(topBar(view)))).toBe(true);
    expect(disabled(applyIn(footer(view)))).toBe(true);
    await act(async () => { release(); });
    await settle();
  });
});

describe("enlace al Pokédex desde la cabecera del editor", () => {
  const renderEditor = async (onOpenPokedex?: (species: number) => void) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const view = fakeContainer();
    const root = createRoot(view as never);
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nContext.Provider value={makeI18n("es", async () => {})}>
            <PokemonEditor saveId="s1" meta={meta} loc={slotRef(0)} tab="main" onTabChange={() => {}} onChanged={() => {}} onOpenPokedex={onOpenPokedex} />
          </I18nContext.Provider>
        </QueryClientProvider>,
      );
    });
    await settle();
    return view;
  };
  const links = (view: FakeNode) => view.querySelector("header.editor-header")!.querySelectorAll("a").filter((a) => a.matches("a.editor-pokedex-link"));

  test("el sprite y el nombre enlazan a la entrada del Pokédex de la especie y un clic la abre en la app", async () => {
    const opened: number[] = [];
    const view = await renderEditor((species) => opened.push(species));

    const [sprite, name] = links(view);
    expect(links(view)).toHaveLength(2);
    expect(sprite!.querySelectorAll(".sprite")).toHaveLength(1);
    expect(name!.text).toBe("Charmander");
    for (const link of [sprite!, name!]) expect(link.attributes.href).toBe("/pokedex/1?game=s1");

    act(() => click(view, name!));
    act(() => click(view, sprite!));
    expect(opened).toEqual([1, 1]);
  });

  test("sin onOpenPokedex la cabecera no tiene enlaces", async () => {
    const view = await renderEditor();
    expect(links(view)).toHaveLength(0);
    expect(view.querySelector("h2")!.text).toContain("Charmander");
  });
});
