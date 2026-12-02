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

describe("pestaña Combate: combate doble con dos rivales", () => {
  const member = (slot: number, name: string, tier: "favorable" | "neutral" | "unfavorable", score: number, moveName: string) => ({
    slot, species: 25, speciesName: name, form: 0, formName: null, nickname: "", spriteKey: "unknown", level: 50,
    stats: [1, 1, 1, 1, 1, 1], types: [], offenseScore: 1, defenseFactor: 1, score, tier,
    bestMove: { move: 1, name: moveName, type: 1, typeName: "Normal", category: 2, power: 50, accuracy: 90, stab: false, effectiveness: 1, score: 1 },
  });
  const NAMES: Record<number, string> = { 7: "Squirtle", 8: "Wartortle", 147: "Dratini", 148: "Dragonair" };
  const FAMILY: Record<number, number> = { 7: 8, 8: 7, 147: 148, 148: 147 };
  const matchupFor = (id: number, party: boolean): Matchup => {
    const base = matchupOf(id, NAMES[id]) as unknown as { target: { family: unknown[] }; ranking: unknown[] };
    base.target.family = [{ stage: 0, members: [
      { species: id, form: 0, speciesName: NAMES[id], formName: null, spriteKey: "unknown" },
      { species: FAMILY[id], form: 0, speciesName: NAMES[FAMILY[id]], formName: null, spriteKey: "unknown" },
    ] }];
    base.ranking = party
      ? [member(0, "Pikachu", id < 100 ? "favorable" : "neutral", 10, `Golpe${id}`), member(1, "Eevee", "neutral", 20, `Placaje${id}`)]
      : [];
    return base as unknown as Matchup;
  };

  const open = (options: { party?: boolean; fail?: number } = {}) => {
    const calls: [number, number, number][] = [];
    Object.assign(api, {
      matchup: async (_id: string, species: number, form: number, level: number) => {
        calls.push([species, form, level]);
        if (species === options.fail) throw new Error("boom");
        return matchupFor(species, options.party ?? true);
      },
    });
    const view = mount();
    const { container } = view;
    const slots = () => container.querySelectorAll("button").filter((b) => b.matches("button.battle-slot"));
    const pick = async (query: string) => {
      view.search(query);
      act(() => click(container, container.querySelector("ul.battle-results")!.querySelector("button") as FakeNode));
      await settle();
    };
    const columns = () => container.querySelectorAll("div").filter((d) => d.matches("div.battle-rival"));
    const rankings = () => container.querySelectorAll("ol").filter((o) => o.matches("ol.battle-ranking"));
    return { view, container, calls, slots, pick, columns, rankings, clear: () => container.querySelector("button.battle-slot-clear") };
  };

  test("AC-6: sin nada elegido, el primer resultado es el Rival 1 con el detalle de siempre y una sola petición", async () => {
    const { container, calls, pick, columns, rankings, slots } = open();
    await pick("squi");
    expect(calls).toEqual([[7, 0, 50]]);
    expect(columns()).toHaveLength(0);
    expect(container.querySelector("div.battle-sections")).not.toBeNull();
    expect(rankings()).toHaveLength(1);
    expect(slots()[0].text).toContain("Squirtle");
    expect(slots()[0].attributes["aria-pressed"]).toBe("true");
  });

  test("AC-7: sin Rival 1 el hueco del Rival 2 no se puede activar y el resultado pulsado es el Rival 1", async () => {
    const { calls, pick, slots, container, view } = open();
    expect(slots()).toHaveLength(2);
    expect(slots()[1].attributes.disabled).toBeDefined();
    act(() => click(container, slots()[1]));
    expect(slots()[1].attributes["aria-pressed"]).toBe("false");
    view.search("squi");
    act(() => click(container, container.querySelector("ul.battle-results")!.querySelector("button") as FakeNode));
    await settle();
    expect(calls).toEqual([[7, 0, 50]]);
    expect(slots()[0].text).toContain("Squirtle");
    expect(slots()[1].text).not.toContain("Squirtle");
    expect(slots()[1].attributes.disabled).toBeUndefined();
  });

  test("AC-8: con el Rival 2 activo el siguiente resultado lo rellena, deja intacto el Rival 1 y muestra dos columnas y un ranking a todo el ancho", async () => {
    const { container, calls, pick, slots, columns, rankings } = open();
    await pick("squi");
    act(() => click(container, slots()[1]));
    expect(slots()[1].attributes["aria-pressed"]).toBe("true");
    await pick("drati");
    expect(calls).toEqual([[7, 0, 50], [147, 0, 50]]);
    expect(slots()[0].text).toContain("Squirtle");
    expect(slots()[1].text).toContain("Dratini");
    expect(columns()).toHaveLength(2);
    expect(columns()[0].text).toContain("Squirtle");
    expect(columns()[1].text).toContain("Dratini");
    expect(columns()[0].text).not.toContain("Dratini");
    expect(rankings()).toHaveLength(1);
    const rows = rankings()[0].querySelectorAll("li").filter((li) => li.matches("li.battle-row"));
    expect(rows).toHaveLength(2);
    expect(rows[0].text).toContain("Golpe7");
    expect(rows[0].text).toContain("Golpe147");
    expect(rows[0].text).toContain("Rival 1: Squirtle");
    expect(rows[0].text).toContain("Rival 2: Dratini");
  });

  test("AC-9: cambiar el nivel o pulsar un miembro de la familia del Rival 2 solo cambia el Rival 2", async () => {
    const { container, calls, pick, slots, columns } = open();
    await pick("squi");
    act(() => click(container, slots()[1]));
    await pick("drati");
    const level = columns()[1].querySelectorAll("input").filter((i) => i.attributes.type === "number")[0];
    act(() => typeInto(level, "30"));
    await settle();
    expect(calls.at(-1)).toEqual([147, 0, 30]);
    expect(calls.filter(([species]) => species === 7)).toEqual([[7, 0, 50]]);
    const member = columns()[1].querySelectorAll("button").filter((b) => b.text.includes("Dragonair"))[0];
    act(() => click(container, member));
    await settle();
    expect(calls.at(-1)).toEqual([148, 0, 30]);
    expect(columns()[0].text).toContain("Squirtle");
    expect(columns()[1].text).toContain("Dragonair");
    expect(calls.filter(([species]) => species === 7)).toEqual([[7, 0, 50]]);
  });

  test("AC-9: el nivel del Rival 1 tampoco arrastra al Rival 2", async () => {
    const { container, calls, pick, slots, columns } = open();
    await pick("squi");
    act(() => click(container, slots()[1]));
    await pick("drati");
    const level = columns()[0].querySelectorAll("input").filter((i) => i.attributes.type === "number")[0];
    act(() => typeInto(level, "70"));
    await settle();
    expect(calls.at(-1)).toEqual([7, 0, 70]);
    expect(calls.filter(([species]) => species === 147)).toEqual([[147, 0, 50]]);
  });

  test("AC-10: quitar el Rival 2 vuelve al detalle de un rival y deja activo el Rival 1", async () => {
    const { container, pick, slots, columns, rankings, clear } = open();
    await pick("squi");
    expect(clear()).toBeNull();
    act(() => click(container, slots()[1]));
    await pick("drati");
    expect(columns()).toHaveLength(2);
    act(() => click(container, clear() as FakeNode));
    await settle();
    expect(columns()).toHaveLength(0);
    expect(container.querySelector("div.battle-sections")).not.toBeNull();
    expect(rankings()).toHaveLength(1);
    expect(container.querySelector("section.battle-detail")?.text).toContain("Squirtle");
    expect(container.querySelector("section.battle-detail")?.text).not.toContain("Dratini");
    expect(slots()[0].attributes["aria-pressed"]).toBe("true");
    expect(slots()[1].attributes["aria-pressed"]).toBe("false");
    expect(slots()[1].text).not.toContain("Dratini");
  });

  test("AC-11: si falla la petición de uno de los rivales se muestra el error y ningún ranking combinado", async () => {
    const { container, pick, slots, rankings } = open({ fail: 147 });
    await pick("squi");
    act(() => click(container, slots()[1]));
    await pick("drati");
    expect(slots()[1].text).toContain("Dratini");
    expect(container.querySelector("section.battle-detail")?.text).toContain("boom");
    expect(rankings()).toHaveLength(0);
    expect(container.querySelectorAll("li").filter((li) => li.matches("li.battle-row"))).toHaveLength(0);
  });

  test("AC-12: con el equipo vacío y dos rivales el ranking avisa de que no hay Pokémon", async () => {
    const { container, pick, slots, rankings, columns } = open({ party: false });
    await pick("squi");
    act(() => click(container, slots()[1]));
    await pick("drati");
    expect(columns()).toHaveLength(2);
    expect(rankings()).toHaveLength(0);
    expect(container.querySelector("section.battle-detail")?.text).toContain("No tienes Pokémon en el equipo");
  });
});
