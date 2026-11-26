import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "../api";
import { click, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Matchup, Meta } from "../types";
import { BattleView } from "./BattleView";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const FIRE = { id: 9, name: "Fuego" }, WATER = { id: 10, name: "Agua" }, DRAGON = { id: 16, name: "Dragón" };
const species = (id: number, name: string, ...types: { id: number; name: string }[]) => ({ id, name, spriteKey: "unknown", helpUrl: "", types });
const meta = {
  types: [FIRE, WATER, DRAGON],
  statNames: [],
  species: [
    species(4, "Charmander", FIRE),
    species(7, "Squirtle", WATER),
    species(8, "Wartortle", WATER),
    species(147, "Dratini", DRAGON),
    species(148, "Dragonair", DRAGON),
    species(149, "Dragonite", DRAGON),
  ],
} as unknown as Meta;

const real = { ...api };
afterEach(() => Object.assign(api, real));

const matchupOf = (id: number, name: string): Matchup => ({
  target: {
    species: id, speciesName: name, form: 0, formName: null, spriteKey: "unknown", level: 50, types: [], baseStats: [1, 1, 1, 1, 1, 1],
    statRanges: Array.from({ length: 6 }, () => ({ min: 1, max: 2 })), forms: [{ form: 0, name: "Normal" }],
    family: [{ stage: 0, members: [
      { species: id, form: 0, speciesName: name, formName: null, spriteKey: "unknown" },
      { species: id === 8 ? 7 : 8, form: 0, speciesName: id === 8 ? "Squirtle" : "Wartortle", formName: null, spriteKey: "unknown" },
    ] }],
    defenses: [],
  },
  ranking: [],
}) as unknown as Matchup;

const settle = async () => { for (let round = 0; round < 3; round++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); }); };

const mount = (current: Meta = meta) => {
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <BattleView saveId="s1" meta={current} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
  });
  return {
    container,
    results: () => container.querySelectorAll("ul").filter((u) => u.matches("ul.battle-results"))[0]?.querySelectorAll("li").map((li) => li.text) ?? [],
    panel: () => (container.querySelector("section.battle-search") as FakeNode).text,
    query: () => container.querySelector("input") as FakeNode,
    addType: (id: number) => {
      act(() => typeInto(container.querySelector("select") as FakeNode, String(id)));
      act(() => click(container, container.querySelector("button.type-filter-add") as FakeNode));
    },
    search: (text: string) => act(() => typeInto(container.querySelector("input") as FakeNode, text)),
  };
};

describe("pestaña Combate: buscador con filtro de tipos", () => {
  test("con la consulta «char» y el filtro Agua solo salen las especies cuyo nombre coincide y tienen Agua; sin coincidencias se avisa", () => {
    const view = mount();
    view.search("char");
    expect(view.results()).toHaveLength(1);
    view.addType(WATER.id);
    expect(view.results()).toEqual([]);
    expect(view.panel()).toContain("Sin resultados");
    view.search("s");
    expect(view.results()).toHaveLength(1);
    expect(view.results()[0]).toContain("Squirtle");
  });

  test("si hay más resultados que el límite se avisa de que la lista está recortada; con justo el límite no", () => {
    const many = Array.from({ length: 41 }, (_, i) => species(1000 + i, `Dragoncito ${i}`, DRAGON));
    const view = mount({ ...meta, species: many } as unknown as Meta);
    view.addType(DRAGON.id);
    expect(view.results()).toHaveLength(40);
    expect(view.panel()).toContain("primeros 40 resultados");

    const exact = mount({ ...meta, species: many.slice(0, 40) } as unknown as Meta);
    exact.addType(DRAGON.id);
    expect(exact.results()).toHaveLength(40);
    expect(exact.panel()).not.toContain("primeros 40 resultados");
  });

  test("con la consulta vacía y el filtro Dragón se listan las especies Dragón en lugar del texto de ayuda, hasta el límite", () => {
    const view = mount();
    expect(view.panel()).toContain("Escribe el nombre");
    view.addType(DRAGON.id);
    expect(view.results()).toHaveLength(3);
    expect(view.results().every((r) => r.includes("Dra"))).toBe(true);
    expect(view.panel()).not.toContain("Escribe el nombre");
  });
});

describe("pestaña Combate: enlace a la entrada de la Pokédex del elegido", () => {
  const open = async () => {
    const calls: [string, number, number, number][] = [];
    Object.assign(api, {
      matchup: async (id: string, species: number, form: number, level: number) => {
        calls.push([id, species, form, level]);
        return matchupOf(species, species === 8 ? "Wartortle" : "Squirtle");
      },
    });
    const view = mount();
    view.search("squi");
    expect(view.results()).toHaveLength(1);
    const container = view.container;
    act(() => click(container, container.querySelector("ul.battle-results")!.querySelector("button") as FakeNode));
    await settle();
    return { view, container, calls };
  };
  const anchors = (container: FakeNode) => container.querySelectorAll("a");

  test("AC-3: pulsar el sprite o el nombre no cambia la selección, el nivel ni la forma de esta pestaña", async () => {
    const { container, calls } = await open();
    expect(calls).toEqual([["s1", 7, 0, 50]]);
    const links = anchors(container);
    expect(links).toHaveLength(2);
    const before = container.text;
    for (const link of links) {
      expect(link.attributes.href).toBe("/pokedex/7?game=s1");
      act(() => click(container, link));
      await settle();
    }
    expect(calls).toEqual([["s1", 7, 0, 50]]);
    expect(container.text).toBe(before);
    expect(container.querySelector("section.battle-detail")?.text).toContain("Squirtle");
  });

  test("AC-4: los resultados de la búsqueda no llevan enlaces a la Pokédex y la familia sigue cambiando la selección", async () => {
    const { view, container, calls } = await open();
    const results = container.querySelector("section.battle-search") as FakeNode;
    expect(view.results()).toHaveLength(1);
    expect(results.querySelectorAll("a")).toHaveLength(0);
    expect(results.querySelectorAll("button").length).toBeGreaterThan(0);
    const family = container.querySelectorAll("button").filter((button) => button.text.includes("Wartortle") && !results.contains(button));
    expect(family.length).toBeGreaterThan(0);
    act(() => click(container, family[0]));
    await settle();
    expect(calls.at(-1)).toEqual(["s1", 8, 0, 50]);
    expect(anchors(container).every((link) => link.attributes.href === "/pokedex/8?game=s1")).toBe(true);
  });
});
