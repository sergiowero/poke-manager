import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { api } from "../api";
import { click, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Meta, PokemonDetail } from "../types";
import { MainTab, PokemonEditor } from "./PokemonEditor";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const FIRE = { id: 9, name: "Fuego" }, GRASS = { id: 11, name: "Planta" };
const species = [
  { id: 1, name: "Bulbasaur", spriteKey: "1", helpUrl: "", types: [GRASS] },
  { id: 2, name: "Butterfree", spriteKey: "2", helpUrl: "", types: [{ id: 6, name: "Bicho" }] },
  { id: 4, name: "Charmander", spriteKey: "4", helpUrl: "", types: [FIRE] },
  { id: 114, name: "Tangela", spriteKey: "114", helpUrl: "", types: [GRASS] },
];
const meta = { species, types: [FIRE, GRASS], heldItems: [], natures: [], statNames: [], maxNicknameLength: 12 } as unknown as Meta;

const speciesOf = (view: FakeNode) =>
  view.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option").map((li) => li.text);

/** Opens the species picker, adds the Grass type to its filter and searches «b». */
const filterByGrassAndSearchB = (view: FakeNode) => {
  act(() => click(view, view.querySelector("button") as FakeNode));
  act(() => typeInto(view.querySelector("select") as FakeNode, String(GRASS.id)));
  act(() => click(view, view.querySelector("button.type-filter-add") as FakeNode));
  act(() => typeInto(view.querySelector("input") as FakeNode, "b"));
};

const wrap = (children: React.ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => (
  <QueryClientProvider client={client}>
    <I18nContext.Provider value={makeI18n("es", async () => {})}>{children}</I18nContext.Provider>
  </QueryClientProvider>
);

describe("selector de especie del editor: filtro por tipos", () => {
  const original = api.pokemon;
  beforeEach(() => { api.pokemon = original; });

  test("en un hueco vacío, con el filtro Planta buscar «b» solo lista las especies Planta que coinciden", async () => {
    api.pokemon = async () => null;
    const view = fakeContainer();
    const root = createRoot(view as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(wrap(<PokemonEditor saveId="s" meta={meta} loc={{ kind: "box", box: 0, slot: 0 }} onChanged={() => {}} />, client));
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

    act(() => click(view, view.querySelector("button") as FakeNode));
    expect(speciesOf(view)).toHaveLength(4);
    filterByGrassAndSearchB(view);

    expect(speciesOf(view).map((text) => text.match(/Bulbasaur|Butterfree|Charmander|Tangela/)?.[0])).toEqual(["Bulbasaur"]);
  });

  test("con un Pokémon ya cargado, la pestaña Principal ofrece el mismo filtro de tipos en su selector de especie", () => {
    const pk = {
      summary: { species: 4, form: 0, speciesName: "Charmander", nickname: "", level: 5, gender: 0, isShiny: false, isEgg: false, heldItem: 0, heldItemName: "" },
      nature: 0, abilityIndex: 0, abilityName: "", friendship: 70,
      options: { forms: [], abilities: [], genders: [] },
      family: [],
    } as unknown as PokemonDetail;
    const speciesOptions = species.map((s) => ({ id: s.id, name: s.name, types: s.types.map((type) => type.id) }));
    const view = fakeContainer();
    const root = createRoot(view as never);
    act(() => {
      root.render(wrap(<MainTab pk={pk} meta={meta} draft={{}} patch={() => {}} applyNow={() => {}} speciesOptions={speciesOptions} busy={false} />));
    });

    act(() => click(view, view.querySelector("button") as FakeNode));
    act(() => typeInto(view.querySelector("select") as FakeNode, String(GRASS.id)));
    act(() => click(view, view.querySelector("button.type-filter-add") as FakeNode));
    act(() => typeInto(view.querySelector("input") as FakeNode, "b"));

    expect(speciesOf(view).map((text) => text.match(/Bulbasaur|Butterfree|Charmander|Tangela/)?.[0])).toEqual(["Bulbasaur"]);
  });
});
