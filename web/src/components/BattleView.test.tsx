import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { click, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Meta } from "../types";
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
