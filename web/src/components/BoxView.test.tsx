import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { click, dropOn, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { NamedOption, PokemonSummary, SaveInfo, SlotRef } from "../types";
import { BoxView, isDimmedByTypes } from "./BoxView";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const DRAG_TYPE = "application/x-poke-manager-slot";
const FIRE: NamedOption = { id: 9, name: "Fuego" }, WATER: NamedOption = { id: 10, name: "Agua" };

const slot = (n: number, kind: "box" | "party" = "box"): SlotRef => ({ kind, box: 0, slot: n });
const pokemon = (n: number, speciesName: string, types: NamedOption[], extra: Partial<PokemonSummary> = {}, kind: "box" | "party" = "box"): PokemonSummary => ({
  loc: slot(n, kind), empty: false, species: n + 1, speciesName, form: 0, formName: "", nickname: "", isNicknamed: false, level: 10, isShiny: false,
  isEgg: false, gender: 0, heldItem: 0, heldItemName: "", spriteKey: "unknown", itemSpriteKey: null, legal: true, locked: false, types, ...extra,
});
const emptySlot = (n: number): PokemonSummary => pokemon(n, "", [], { empty: true });

const charmander = pokemon(0, "Charmander", [FIRE]);
const squirtle = pokemon(1, "Squirtle", [WATER]);
const egg = pokemon(2, "Huevo", [FIRE], { isEgg: true });
const empty = emptySlot(3);
const partyCharmander = pokemon(0, "Charmander", [FIRE], {}, "party");
const partySquirtle = pokemon(1, "Squirtle", [WATER], {}, "party");

const info = { boxCount: 1, boxSlotCount: 30, partyCount: 2, generation: 7 } as SaveInfo;

const mount = (content: { box?: PokemonSummary[] } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["box", "s1", 0], { index: 0, name: "Caja 1", slots: content.box ?? [charmander, squirtle, egg, empty] });
  client.setQueryData(["boxes", "s1"], [{ index: 0, name: "Caja 1", count: 3 }]);
  client.setQueryData(["party", "s1"], [partyCharmander, partySquirtle]);
  const selected: SlotRef[] = [];
  const transfers: { from: SlotRef; to: SlotRef; copy: boolean }[] = [];
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={makeI18n("es", async () => {})}>
          <BoxView saveId="s1" info={info} box={0} onBoxChange={() => {}} selected={null} onSelect={(loc) => selected.push(loc)}
            onTransfer={(from, to, copy) => transfers.push({ from, to, copy })} types={[FIRE, WATER]} />
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
  });
  const slots = () => container.querySelectorAll("button").filter((b) => b.matches("button.slot"));
  return {
    slots, selected, transfers, container,
    dimmed: () => slots().map((b) => (b.getAttribute("class") ?? "").split(" ").includes("type-dim")),
    addType: (id: number) => {
      act(() => typeInto(container.querySelector("select.type-filter-select") as FakeNode, String(id)));
      act(() => click(container, container.querySelector("button.type-filter-add") as FakeNode));
    },
  };
};

describe("vista Cajas: filtro por tipos", () => {
  test("con el filtro Fuego Charmander se ve normal y Squirtle, el huevo y el hueco vacío se atenúan, en la caja y en el equipo", () => {
    const view = mount();
    expect(view.dimmed()).toEqual([false, false, false, false, false, false]);

    view.addType(FIRE.id);

    // party first (Charmander, Squirtle), then the box (Charmander, Squirtle, egg, empty)
    expect(view.dimmed()).toEqual([false, true, false, true, true, true]);
  });

  test("los huecos atenuados siguen en su sitio, seleccionables y como destino de arrastre", () => {
    const view = mount();
    view.addType(FIRE.id);
    const cells = view.slots();
    expect(cells).toHaveLength(6);
    const dimmedEmpty = cells[5];
    expect(dimmedEmpty.getAttribute("class")).toContain("empty");
    expect(dimmedEmpty.getAttribute("disabled")).toBeNull();
    act(() => click(view.container, dimmedEmpty));
    expect(view.selected).toEqual([empty.loc]);
    expect(cells[3].getAttribute("draggable")).toBe("true"); // a dimmed Squirtle can still be dragged
  });

  test("soltar un Pokémon sobre un hueco atenuado lo transfiere igual que sobre uno normal", () => {
    const view = mount();
    view.addType(FIRE.id);
    const cells = view.slots();
    const dimmedEmpty = cells[5];
    expect(dimmedEmpty.getAttribute("class")).toContain("type-dim");
    let accepted = false;
    act(() => { accepted = dropOn(dimmedEmpty, { [DRAG_TYPE]: JSON.stringify(charmander.loc) }); });
    expect(accepted).toBe(true); // the dimmed slot accepts the dragover, so the browser lets the drop happen
    expect(view.transfers).toEqual([{ from: charmander.loc, to: empty.loc, copy: false }]);
  });

  test("con dos tipos coincide cualquiera de ellos y al limpiar el filtro nada se atenúa", () => {
    const view = mount();
    view.addType(FIRE.id);
    view.addType(WATER.id);
    expect(view.dimmed()).toEqual([false, false, false, false, true, true]);
    act(() => click(view.container, view.container.querySelector("button.type-filter-clear") as FakeNode));
    expect(view.dimmed()).toEqual([false, false, false, false, false, false]);
  });
});

describe("isDimmedByTypes", () => {
  test("un filtro vacío nunca atenúa nada, ni huecos ni huevos", () => {
    for (const p of [charmander, egg, empty]) expect(isDimmedByTypes(p, [])).toBe(false);
  });

  test("con filtro, solo los Pokémon que no son huevo y tienen alguno de los tipos se ven normales", () => {
    expect(isDimmedByTypes(charmander, [FIRE.id])).toBe(false);
    expect(isDimmedByTypes(squirtle, [FIRE.id])).toBe(true);
    expect(isDimmedByTypes(egg, [FIRE.id])).toBe(true);
    expect(isDimmedByTypes(empty, [FIRE.id])).toBe(true);
  });
});

describe("vista Cajas: copiar el nombre", () => {
  const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  afterEach(() => {
    if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
  });

  const copyButtons = (view: ReturnType<typeof mount>) => view.container.querySelectorAll("button").filter((b) => b.matches("button.copy-name"));
  const withClipboard = () => {
    const written: string[] = [];
    Object.defineProperty(globalThis, "navigator", {
      value: { clipboard: { writeText: async (text: string) => { written.push(text); } } }, configurable: true, writable: true,
    });
    return written;
  };

  test("cada hueco ocupado que no es huevo tiene su botón (equipo y caja); el huevo y el hueco vacío no", () => {
    const view = mount();

    expect(view.slots()).toHaveLength(6);
    expect(copyButtons(view).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Copiar el nombre de Charmander", "Copiar el nombre de Squirtle", // equipo
      "Copiar el nombre de Charmander", "Copiar el nombre de Squirtle", // caja (sin huevo ni hueco vacío)
    ]);
  });

  test("en una forma alternativa el botón nombra la especie y la forma, no el mote", () => {
    const view = mount({ box: [pokemon(0, "Vulpix", [FIRE], { formName: "Alola", nickname: "Copo", isNicknamed: true })] });

    expect(copyButtons(view).map((b) => b.getAttribute("aria-label"))).toContain("Copiar el nombre de Vulpix · Alola");
  });

  test("el botón es hermano del botón del hueco, no un descendiente: un botón dentro de otro no es HTML válido", () => {
    const view = mount();

    for (const button of copyButtons(view)) {
      expect(button.parentNode?.querySelectorAll("button.slot")).toHaveLength(1);
      expect(view.slots().some((slot) => slot.contains(button))).toBe(false);
    }
  });

  test("pulsarlo copia el nombre y no selecciona, mueve ni clona el hueco", async () => {
    const written = withClipboard();
    const view = mount();

    act(() => click(view.container, copyButtons(view)[3]));
    await act(async () => { await Promise.resolve(); });

    expect(written).toEqual(["Squirtle"]);
    expect(copyButtons(view)[3].getAttribute("data-state")).toBe("copied");
    expect(view.selected).toEqual([]);
    expect(view.transfers).toEqual([]);
  });
});
