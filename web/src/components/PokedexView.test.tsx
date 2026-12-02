import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "../api";
import { click, fakeContainer, installFakeDom, pressKey, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { EvolutionMember, EvolutionStage, Meta, Pokedex, PokedexDetail, PokedexEntry } from "../types";
import { memoryRouter, RouterContext, type Router } from "../useRoute";
import { PokedexView } from "./PokedexView";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const real = { pokedex: api.pokedex, pokedexDetail: api.pokedexDetail };
afterEach(() => { api.pokedex = real.pokedex; api.pokedexDetail = real.pokedexDetail; });

const WATER = { id: 10, name: "Agua" }, FLYING = { id: 2, name: "Volador" }, GRASS = { id: 11, name: "Planta" }, FAIRY = { id: 17, name: "Hada" };
/** Rowlet and Pelipper are caught in the save; the rest are not. */
const CAUGHT = [722, 279];
const entry = (species: number, name: string, regionalNumber: number | null, region: string, regionName: string, ...types: { id: number; name: string }[]): PokedexEntry =>
  ({ species, name, regionalNumber, spriteKey: "unknown", types, region, regionName, obtain: ["wild"], caught: CAUGHT.includes(species) });

const dex: Pokedex = {
  mainDex: "updated-alola",
  dexes: [
    { id: "updated-alola", name: "Alola", main: true, count: 4 },
    { id: "national", name: "Pokédex Nacional", main: false, count: 5 },
  ],
  regions: [{ id: "kanto", name: "Kanto" }, { id: "hoenn", name: "Hoenn" }, { id: "kalos", name: "Kalos" }, { id: "alola", name: "Alola" }],
  entries: [
    entry(722, "Rowlet", 1, "alola", "Alola", GRASS, FLYING),
    entry(279, "Pelipper", 40, "hoenn", "Hoenn", WATER, FLYING),
    entry(669, "Flabébé", 90, "kalos", "Kalos", FAIRY),
    entry(130, "Gyarados", 100, "kanto", "Kanto", WATER, FLYING),
    entry(7, "Squirtle", null, "kanto", "Kanto", WATER),
  ],
  caughtCount: 2,
};

const detailOf = (language: Language): PokedexDetail => ({
  species: 722,
  name: "Rowlet",
  spriteKey: "unknown",
  types: [GRASS, FLYING],
  description: language === "es" ? "Planea sin hacer ruido." : "It glides silently.",
  region: "alola",
  regionName: "Alola",
  nationalNumber: 722,
  numbers: [{ dex: "original-alola", name: "Alola", number: 1 }, { dex: "original-melemele", name: "Melemele", number: 1 }],
  baseStats: [68, 55, 55, 50, 50, 42],
  forms: [{ form: 0, name: "Normal", spriteKey: "unknown" }],
  form: 0,
  formName: "",
  level: 50,
  statRanges: [[160, 250], [60, 130], [60, 130], [56, 120], [56, 120], [48, 110]].map(([min, max]) => ({ min, max })),
  defenses: [
    { type: 9, name: "Fuego", multiplier: 2 }, { type: 14, name: "Hielo", multiplier: 2 },
    { type: 10, name: "Agua", multiplier: 0.5 }, { type: 4, name: "Tierra", multiplier: 0 },
  ],
  obtain: [
    { kind: "gift", locations: [{ id: 6, name: "Ruta 1", minLevel: 5, maxLevel: 5 }], fromSpecies: null, fromSpeciesName: null, version: null },
    { kind: "evolution", locations: [], fromSpecies: 25, fromSpeciesName: "Pikachu", version: null },
  ],
  recommendation: {
    role: "physical", nature: 3, natureName: "Firme", upStat: 1, downStat: 3, evs: [0, 252, 0, 0, 0, 252],
    moves: [{ id: 1, name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: null }],
  },
  helpUrl: "",
  family: [
    { stage: 0, members: [{ species: 133, speciesName: "Eevee", form: 0, formName: "", spriteKey: "unknown", evolutionLevel: null, conditions: [] }] },
    {
      stage: 1,
      members: [{
        species: 134, speciesName: "Vaporeon", form: 0, formName: "", spriteKey: "unknown", evolutionLevel: null,
        conditions: [{ kind: "useItem", level: null, detail: language === "es" ? "Piedra Agua" : "Water Stone" }],
      }],
    },
  ],
});

const meta = {
  types: [GRASS, WATER, FLYING, FAIRY],
  statNames: ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"],
} as unknown as Meta;

interface Mounted {
  container: FakeNode;
  client: QueryClient;
  root: Root;
  render: (language: Language) => void;
}

/** Species requested through api.pokedexDetail, in order. */
let requested: number[] = [];
/** Every request of api.pokedexDetail with its form and level. */
let calls: { species: number; form: number; level: number }[] = [];
/** When true, the fake API gives every species a Mega form besides the base one. */
let withMega = false;
const MEGA_FORMS = [{ form: 0, name: "Normal", spriteKey: "unknown" }, { form: 1, name: "Mega Rowlet", spriteKey: "mega" }];
/** Stat ranges the fake API returns for a level: the level in every cell, so a test can tell which level a table shows. */
const rangesAt = (level: number) => Array.from({ length: 6 }, () => ({ min: level, max: level * 2 }));
/** When set, replaces the family of every detail the fake API returns. */
let familyOverride: EvolutionStage[] | null = null;
/** When set, the detail of this species only resolves when the test calls the returned function. */
let held: { species: number; release: () => void } | null = null;
afterEach(() => { requested = []; calls = []; withMega = false; familyOverride = null; held = null; });

function mount(language: Language = "es", data: Pokedex = dex, router: Router = memoryRouter("/pokedex")): Mounted {
  api.pokedex = (async () => data) as typeof api.pokedex;
  api.pokedexDetail = (async (_id: string, species: number, form = 0, level = 50) => {
    requested.push(species);
    calls.push({ species, form, level });
    if (held && held.species === species) await new Promise<void>((resolve) => { held!.release = resolve; });
    const mega = withMega && form === 1;
    return {
      ...detailOf(currentLanguage), species, name: data.entries.find((e) => e.species === species)?.name ?? "Pikachu",
      ...(familyOverride ? { family: familyOverride } : {}),
      ...(withMega ? { forms: MEGA_FORMS } : {}),
      form: withMega ? form : 0, formName: mega ? "Mega Rowlet" : "", level, statRanges: rangesAt(level),
      ...(mega ? {
        spriteKey: "mega", types: [FAIRY], baseStats: [78, 100, 100, 100, 100, 100],
        defenses: [{ type: 3, name: "Veneno", multiplier: 2 }, { type: 8, name: "Acero", multiplier: 2 }, { type: 15, name: "Dragón", multiplier: 0 }],
      } : {}),
    };
  }) as typeof api.pokedexDetail;
  currentLanguage = language;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["pokedex", "s1"], data);
  const container = fakeContainer();
  const root = createRoot(container as never);
  const render = (lang: Language) => act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <I18nContext.Provider value={makeI18n(lang, async () => {})}>
          <RouterContext.Provider value={router}>
            <PokedexView saveId="s1" meta={meta} />
          </RouterContext.Provider>
        </I18nContext.Provider>
      </QueryClientProvider>,
    );
  });
  render(language);
  return { container, client, root, render };
}

let currentLanguage: Language = "es";

const names = (c: FakeNode) => [
  ...c.querySelectorAll("div.dex-card"), ...c.querySelectorAll("tr.dex-row"),
].map((node) => (node.querySelector("span.dex-name") ?? node.querySelector("td.dex-name"))!.text);
const search = (c: FakeNode, text: string) => act(() => typeInto(c.querySelector("input.dex-query")!, text));
const addType = (c: FakeNode, id: number) => {
  act(() => typeInto(c.querySelector("select.type-filter-select")!, String(id)));
  act(() => click(c, c.querySelector("button.type-filter-add")!));
};
const page = () => (globalThis as unknown as { window: { scrollY: number } }).window;
/** The user scrolls the list down to `offset` px. */
const scrollTo = (offset: number) => { page().scrollY = offset; };
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

describe("filters of the Pokédex tab", () => {
  test("AC-16: typing a name with other case or without accents keeps only the entries that match", () => {
    const { container } = mount();
    expect(names(container)).toHaveLength(5);
    search(container, "FLABEBE");
    expect(names(container)).toEqual(["Flabébé"]);
  });

  test("AC-17: selecting Water and Flying leaves the species with both, and removing the filter restores the list", () => {
    const { container } = mount();
    addType(container, WATER.id);
    expect(names(container)).toEqual(["Pelipper", "Gyarados", "Squirtle"]);
    addType(container, FLYING.id);
    expect(names(container)).toEqual(["Pelipper", "Gyarados"]);
    act(() => click(container, container.querySelector("button.type-filter-clear")!));
    expect(names(container)).toHaveLength(5);
  });

  test("AC-18: the region filter keeps the species of that region and combines with the name and type filters", () => {
    const { container } = mount();
    act(() => typeInto(container.querySelector("select.dex-region-filter")!, "kanto"));
    expect(names(container)).toEqual(["Gyarados", "Squirtle"]);
    addType(container, FLYING.id);
    expect(names(container)).toEqual(["Gyarados"]);
    search(container, "pel");
    expect(names(container)).toEqual([]);
    act(() => typeInto(container.querySelector("select.dex-region-filter")!, "hoenn"));
    expect(names(container)).toEqual(["Pelipper"]);
  });

  test("AC-19: filters that match nothing show the empty message instead of the list", () => {
    const { container } = mount();
    search(container, "zzz");
    expect(names(container)).toEqual([]);
    expect(container.querySelector("p.dex-empty")!.text).toContain("Ningún Pokémon coincide");
    expect(container.querySelector("ul.dex-cards")).toBeNull();
    expect(container.querySelector("table.dex-table")).toBeNull();
  });

  test("the selector changes the numbering: the game's regional dex (entries without a number show a dash) or the national one in species order", () => {
    const { container } = mount();
    const numbers = () => container.querySelectorAll("span.dex-number").map((n) => n.text);
    expect(numbers()).toEqual(["#001", "#040", "#090", "#100", "—"]);
    expect(container.querySelector("select.dex-mode")!.querySelectorAll("option").map((o) => o.text)).toEqual(["Alola", "Pokédex Nacional"]);
    act(() => typeInto(container.querySelector("select.dex-mode")!, "national"));
    expect(numbers()).toEqual(["#007", "#130", "#279", "#669", "#722"]);
    expect(names(container)).toEqual(["Squirtle", "Gyarados", "Pelipper", "Flabébé", "Rowlet"]);
  });
});

describe("a game whose main dex is the national one", () => {
  const nationalOnly: Pokedex = {
    mainDex: "national",
    dexes: [{ id: "national", name: "Pokédex Nacional", main: true, count: 2 }],
    regions: dex.regions,
    entries: [entry(7, "Squirtle", null, "kanto", "Kanto", WATER), entry(1, "Bulbasaur", null, "kanto", "Kanto", GRASS)],
    caughtCount: 0,
  };

  test("starts in the national numbering, with the only option selected, instead of showing dashes", () => {
    const { container } = mount("es", nationalOnly);
    expect(container.querySelector("select.dex-mode")!.querySelectorAll("option").map((o) => o.text)).toEqual(["Pokédex Nacional"]);
    expect(container.querySelectorAll("span.dex-number").map((n) => n.text)).toEqual(["#001", "#007"]);
    expect(names(container)).toEqual(["Bulbasaur", "Squirtle"]);
  });
});

describe("view modes", () => {
  test("AC-20: Cards and List both show number, sprite, name and the type badges with the type-N class of each type", () => {
    const { container } = mount();
    const check = (selector: string) => {
      const first = container.querySelector(selector)!;
      expect(first.querySelector(".dex-number")!.text).toBe("#001");
      expect(first.querySelectorAll(".sprite").length).toBe(1);
      expect(first.querySelector(".dex-name")!.text).toBe("Rowlet");
      expect(first.querySelectorAll(".type-badge").map((b) => [b.attributes.class, b.text])).toEqual([
        ["type-badge type-11", "Planta"], ["type-badge type-2", "Volador"],
      ]);
    };
    check("div.dex-card");
    act(() => click(container, container.querySelector("button.dex-view-list")!));
    expect(container.querySelector("ul.dex-cards")).toBeNull();
    check("tr.dex-row");
    expect(container.querySelectorAll("tr.dex-row")).toHaveLength(5);
    act(() => click(container, container.querySelector("button.dex-view-cards")!));
    check("div.dex-card");
  });

  test("the obtain summary of each entry is drawn as chips", () => {
    const { container } = mount();
    expect(container.querySelector("div.dex-card")!.querySelector(".dex-obtain-chip")!.text).toBe("Salvaje");
  });
});

describe("species detail", () => {
  test("AC-21: opening an entry by click or by Enter shows its detail, and Back returns to the list with the same filters, search, numbering and view", async () => {
    const { container } = mount();
    search(container, "r");
    addType(container, FLYING.id);
    act(() => typeInto(container.querySelector("select.dex-mode")!, "national"));
    act(() => click(container, container.querySelector("button.dex-view-list")!));
    const before = names(container);
    expect(before).toEqual(["Gyarados", "Pelipper", "Rowlet"]);

    act(() => click(container, container.querySelector("tr.dex-row")!));
    await flush();
    expect(container.querySelector("div.dex-detail")).not.toBeNull();
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Gyarados");
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(names(container)).toEqual(before);
    expect((container.querySelector("input.dex-query") as FakeNode & { value: string }).value).toBe("r");
    expect(container.querySelector("button.dex-view-list")!.attributes["aria-pressed"]).toBe("true");
    expect(container.querySelector("button.type-chip")).not.toBeNull();

    act(() => typeInto(container.querySelector("select.dex-mode")!, "regional"));
    act(() => click(container, container.querySelector("button.dex-view-cards")!));
    act(() => pressKey(container.querySelector("div.dex-card")!, "Enter"));
    await flush();
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Rowlet");
  });

  test("the detail colours each base stat bar with the tier class of the shared helper", async () => {
    const { container } = mount();
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    const tiers = container.querySelectorAll("div.dex-detail section.dex-stats .dex-stat-fill").map((f) => f.getAttribute("class")!.split(" ").pop());
    expect(tiers).toEqual(["dex-stat-mid", "dex-stat-low", "dex-stat-low", "dex-stat-low", "dex-stat-low", "dex-stat-low"]);
  });

  test("AC-22: the detail shows sprite, types, description, region, national and regional numbers, base stats, obtain methods and the labelled recommendation", async () => {
    const { container } = mount();
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    const page = container.querySelector("div.dex-detail")!;
    expect(page.querySelectorAll(".sprite").length).toBeGreaterThan(0);
    expect(page.querySelectorAll(".type-badge").map((b) => b.text)).toContain("Planta");
    expect(page.querySelector("p.dex-description")!.text).toBe("Planea sin hacer ruido.");
    expect(page.querySelector("dd.dex-region")!.text).toBe("Alola");
    expect(page.querySelector("dd.dex-national")!.text).toBe("#722");
    expect(page.querySelector("ul.dex-numbers")!.text).toContain("Melemele #001");
    expect(page.querySelector("section.dex-stats")!.text).toContain("Velocidad42");
    const obtain = page.querySelector("ul.dex-methods")!.text;
    expect(obtain).toContain("Regalo o encuentro estático");
    expect(obtain).toContain("Ruta 1");
    expect(obtain).toContain("Nv. 5");
    expect(obtain).toContain("Evoluciona de Pikachu");
    const recommendation = page.querySelector("section.dex-recommendation")!;
    expect(recommendation.querySelector("p.dex-suggestion")!.text).toContain("Sugerencia automática");
    expect(recommendation.querySelector("p.dex-role")!.text).toBe("Atacante físico");
    expect(recommendation.querySelector("p.dex-nature")!.text).toContain("Firme: sube Ataque y baja At. Esp.");
    expect(recommendation.querySelector("p.dex-evs")!.text).toContain("252 Ataque / 252 Velocidad");
    expect(recommendation.querySelector("ul.dex-moves")!.text).toContain("Placaje");
  });

  test("AC-7: the detail has an «Evolution family» section with the sentence under each evolution, in the active language", async () => {
    const { container, client, render } = mount("es");
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    const section = container.querySelector("div.dex-detail")!.querySelector("section.dex-family")!;
    expect(section.querySelector("h3")!.text).toBe("Familia evolutiva");
    expect(section.text).toContain("Eevee");
    expect(section.querySelectorAll("li.evolution-condition").map((c) => c.text)).toEqual(["Usar Piedra Agua"]);

    currentLanguage = "en";
    render("en");
    await act(async () => { await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "status" }); });
    await flush();
    const english = container.querySelector("section.dex-family")!;
    expect(english.querySelector("h3")!.text).toBe("Evolution family");
    expect(english.querySelectorAll("li.evolution-condition").map((c) => c.text)).toEqual(["Use Water Stone"]);
  });

  test("AC-23: when the language changes the texts update and the same detail stays open", async () => {
    const { container, client, render } = mount("es");
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    expect(container.querySelector("p.dex-description")!.text).toBe("Planea sin hacer ruido.");

    currentLanguage = "en";
    render("en");
    await act(async () => { await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "status" }); });
    await flush();

    const page = container.querySelector("div.dex-detail")!;
    expect(page).not.toBeNull();
    expect(page.querySelector("h2")!.text).toContain("Rowlet");
    expect(page.querySelector("p.dex-description")!.text).toBe("It glides silently.");
    expect(page.querySelector("button.dex-back")!.text).toBe("← Back to the Pokédex");
    expect(page.querySelector("p.dex-suggestion")!.text).toContain("Automatic suggestion");
  });
});

describe("level and form selectors of the species page", () => {
  const detailPage = (c: FakeNode) => c.querySelector("div.dex-detail")!;
  const controls = (c: FakeNode) => detailPage(c).querySelector("div.battle-controls")!;
  const slider = (c: FakeNode) => controls(c).querySelectorAll("input").find((i) => i.attributes.type === "range")!;
  const numberInput = (c: FakeNode) => controls(c).querySelectorAll("input").find((i) => i.attributes.type === "number")!;
  const formSelect = (c: FakeNode) => controls(c).querySelector("select");
  const statsTable = (c: FakeNode) => detailPage(c).querySelector("table.battle-stats")!;
  const headers = (c: FakeNode) => statsTable(c).querySelector("thead")!.querySelectorAll("th").map((th) => th.text);
  const cells = (c: FakeNode) => statsTable(c).querySelector("tbody")!.querySelectorAll("tr").map((row) => row.querySelectorAll("td").map((td) => td.text));
  const openRowlet = async (router: Router = memoryRouter("/pokedex")) => {
    const mounted = mount("es", dex, router);
    act(() => click(mounted.container, mounted.container.querySelector("div.dex-card")!));
    await flush();
    return mounted;
  };

  test("AC-5: the page shows a level slider and a number input from 1 to 100 at 50, and base, minimum and maximum columns", async () => {
    const { container } = await openRowlet();
    for (const input of [slider(container), numberInput(container)]) {
      expect(input.attributes.min).toBe("1");
      expect(input.attributes.max).toBe("100");
      expect((input as FakeNode & { value: string }).value).toBe("50");
    }
    expect(headers(container)).toEqual(["Estadística", "Base", "Nv. 50: mín", "máx"]);
    expect(cells(container)[0]).toEqual(["68", "50", "100"]);
    expect(calls).toEqual([{ species: 722, form: 0, level: 50 }]);
  });

  test("AC-6: moving the slider or typing 75 requests the detail at that level, shows its ranges and leaves the URL alone", async () => {
    const router = memoryRouter("/pokedex");
    const { container } = await openRowlet(router);

    act(() => typeInto(slider(container), "20"));
    await flush();
    expect(calls.at(-1)).toEqual({ species: 722, form: 0, level: 20 });
    expect(cells(container)[0]).toEqual(["68", "20", "40"]);

    act(() => typeInto(numberInput(container), "75"));
    await flush();
    expect(calls.at(-1)).toEqual({ species: 722, form: 0, level: 75 });
    expect(cells(container)[0]).toEqual(["68", "75", "150"]);
    expect(headers(container)[2]).toBe("Nv. 75: mín");
    expect(router.path()).toBe("/pokedex/722");
    expect(router.entries).toEqual(["/pokedex", "/pokedex/722"]);
  });

  test("AC-7: a species with a single form shows no form selector", async () => {
    const { container } = await openRowlet();
    expect(formSelect(container)).toBeNull();
    expect(detailPage(container).querySelector("ul.dex-forms")).toBeNull();
  });

  test("AC-8: choosing the Mega requests that form and shows its sprite, name, types and stats, keeps the description and the URL, and adds no history entry", async () => {
    withMega = true;
    const router = memoryRouter("/pokedex");
    const { container } = await openRowlet(router);
    expect(formSelect(container)!.querySelectorAll("option").map((o) => o.text)).toEqual(["Normal", "Mega Rowlet"]);
    const description = detailPage(container).querySelector("p.dex-description")!.text;

    act(() => typeInto(formSelect(container)!, "1"));
    await flush();

    expect(calls.at(-1)).toEqual({ species: 722, form: 1, level: 50 });
    const page = detailPage(container);
    expect(page.querySelector("h2")!.text).toContain("Rowlet · Mega Rowlet");
    expect(page.querySelector("section.dex-hero")!.querySelector("img")!.attributes.src).toBe("/api/sprites/pokemon/mega.png");
    expect(page.querySelector("div.dex-types")!.querySelectorAll(".type-badge").map((b) => b.text)).toEqual(["Hada"]);
    expect(cells(container)[0]![0]).toBe("78");
    expect(page.querySelector("p.dex-description")!.text).toBe(description);
    expect(router.path()).toBe("/pokedex/722");
    expect(router.entries).toEqual(["/pokedex", "/pokedex/722"]);
  });

  describe("copy name", () => {
    const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    afterEach(() => {
      if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
    });
    const withClipboard = () => {
      const written: string[] = [];
      Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { writeText: async (text: string) => { written.push(text); } } }, configurable: true, writable: true,
      });
      return written;
    };
    const copyButton = (container: FakeNode) => detailPage(container).querySelector("section.dex-hero")!.querySelector("button.copy-name")!;

    test("the hero has a copy button next to the name that copies the species alone for the default form", async () => {
      const written = withClipboard();
      const { container } = await openRowlet();

      expect(copyButton(container).getAttribute("aria-label")).toBe("Copiar el nombre de Rowlet");
      act(() => click(container, copyButton(container)));
      await flush();

      expect(written).toEqual(["Rowlet"]);
      expect(copyButton(container).getAttribute("data-state")).toBe("copied");
    });

    test("with a form selected it copies 'Species · Form' of the form shown", async () => {
      const written = withClipboard();
      withMega = true;
      const { container } = await openRowlet();
      act(() => typeInto(formSelect(container)!, "1"));
      await flush();

      act(() => click(container, copyButton(container)));
      await flush();

      expect(written).toEqual(["Rowlet · Mega Rowlet"]);
    });
  });

  test("AC-8: the family member of the selected form is the highlighted one", async () => {
    withMega = true;
    familyOverride = [{ stage: 0, members: [
      { species: 722, speciesName: "Rowlet", form: 0, formName: "", spriteKey: "unknown", evolutionLevel: null, conditions: [] },
      { species: 722, speciesName: "Rowlet", form: 1, formName: "Mega", spriteKey: "mega", evolutionLevel: null, conditions: [] },
    ] }];
    const { container } = await openRowlet();
    const pressed = () => container.querySelector("section.dex-family")!.querySelectorAll("button.battle-family-member").map((b) => b.attributes["aria-pressed"]);
    expect(pressed()).toEqual(["true", "false"]);

    act(() => typeInto(formSelect(container)!, "1"));
    await flush();

    expect(pressed()).toEqual(["false", "true"]);
  });

  test("AC-9: opening another family member starts at its base form and keeps the chosen level", async () => {
    withMega = true;
    familyOverride = [{ stage: 0, members: [
      { species: 722, speciesName: "Rowlet", form: 0, formName: "", spriteKey: "unknown", evolutionLevel: null, conditions: [] },
      { species: 279, speciesName: "Pelipper", form: 0, formName: "", spriteKey: "unknown", evolutionLevel: null, conditions: [] },
    ] }];
    const { container } = await openRowlet();
    act(() => typeInto(numberInput(container), "70"));
    await flush();
    act(() => typeInto(formSelect(container)!, "1"));
    await flush();
    expect(calls.at(-1)).toEqual({ species: 722, form: 1, level: 70 });

    act(() => click(container, container.querySelector("section.dex-family")!.querySelectorAll("button.battle-family-member")[1]!));
    await flush();

    expect(calls.at(-1)).toEqual({ species: 279, form: 0, level: 70 });
    expect((numberInput(container) as FakeNode & { value: string }).value).toBe("70");
    expect(detailPage(container).querySelector("h2")!.text).not.toContain("Mega");
  });

  test("the chosen level is kept when going back to the list and opening another species", async () => {
    const { container } = await openRowlet();
    act(() => typeInto(slider(container), "33"));
    await flush();
    act(() => click(container, container.querySelector("button.dex-back")!));
    act(() => click(container, container.querySelectorAll("div.dex-card")[1]!));
    await flush();
    expect(calls.at(-1)).toEqual({ species: 279, form: 0, level: 33 });
  });

  test("AC-10: the hero, the evolution family and the recommendation are full-width boxes; how-to-get-it is not", async () => {
    const { container } = await openRowlet();
    const classes = (selector: string) => detailPage(container).querySelector(selector)!.attributes.class.split(" ");
    expect(classes("section.dex-hero")).toContain("battle-box-wide");
    expect(classes("section.dex-family")).toContain("battle-box-wide");
    expect(classes("section.dex-obtain-section")).not.toContain("battle-box-wide");
    expect(classes("section.dex-recommendation")).toContain("battle-box-wide");
  });

  const cssRule = (selector: string) => {
    const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
    return css.split("\n").find((line) => line.startsWith(`${selector} {`)) ?? "";
  };

  test("AC-1: the hero sprite animates its transform like the box slots and keeps its circle, shadow and padding", () => {
    const hero = cssRule(".dex-hero > .sprite");
    expect(hero).toContain("transition: transform .2s");
    expect(hero).toContain("border-radius: 50%");
    expect(hero).toContain("box-shadow: var(--shadow)");
    expect(hero).toContain("padding: .35rem");
    expect(hero).toContain("background: var(--panel)");
  });

  test("AC-2: hovering the hero sprite scales it to 1.08, the same as the box slots", () => {
    expect(cssRule(".dex-hero > .sprite:hover")).toContain("transform: scale(1.08)");
  });

  test("AC-3: the box slots keep their transition and hover scale", () => {
    expect(cssRule(".slot .sprite")).toContain("transition: transform .2s");
    expect(cssRule(".slot:hover .sprite")).toContain("transform: scale(1.08)");
  });

  test("AC-4: the Pokémon sprite is a direct child of the hero", async () => {
    const { container } = await openRowlet();
    const sprite = detailPage(container).querySelector("section.dex-hero")!.childNodes.find((child) => child.matches(".sprite"));
    expect(sprite).toBeDefined();
  });
});

describe("weaknesses and strengths of the species page", () => {
  const detailPage = (c: FakeNode) => c.querySelector("div.dex-detail")!;
  const box = (c: FakeNode) => detailPage(c).querySelector("section.dex-defenses")!;
  const formSelect = (c: FakeNode) => detailPage(c).querySelector("div.battle-controls")!.querySelector("select")!;
  const openRowlet = async () => {
    const mounted = mount("es");
    act(() => click(mounted.container, mounted.container.querySelector("div.dex-card")!));
    await flush();
    return mounted;
  };
  /** Type badges of each group, by the label of the group (×4, ×2, ×0.5, ×0.25, ×0); empty groups read "Ninguna". */
  const groups = (c: FakeNode) => Object.fromEntries(
    box(c).querySelectorAll("div.battle-defense-group").map((g) => [g.querySelector("dt")!.text, g.querySelector("dd")!.text]),
  );

  test("AC-4: a section labelled «Debilidades y fortalezas» lists the weaknesses and strengths with a badge per type and None in empty groups", async () => {
    const { container } = await openRowlet();
    expect(box(container).attributes["aria-label"]).toBe("Debilidades y fortalezas");
    expect(box(container).querySelectorAll("section.battle-defense-section").map((s) => s.attributes["aria-label"])).toEqual(["Debilidades", "Fortalezas"]);
    expect(box(container).querySelectorAll(".type-badge").length).toBe(4);
    expect(groups(container)).toEqual({ "×4": "Ninguna", "×2": "FuegoHielo", "×0.5": "Agua", "×0.25": "Ninguna", "×0": "Tierra" });
  });

  test("AC-4: the groups are the same ones the Battle tab shows, in English too", async () => {
    const { container, render } = await openRowlet();
    render("en");
    await flush();
    expect(box(container).attributes["aria-label"]).toBe("Weaknesses and strengths");
    expect(groups(container)["×4"]).toBe("None");
  });

  test("AC-5: after the hero, a left column holds data and how-to-get-it and a right column holds stats over weaknesses-and-strengths; none is full width", async () => {
    const { container } = await openRowlet();
    const page = detailPage(container);
    const columns = page.querySelectorAll("div.dex-column");
    expect(columns).toHaveLength(2);
    expect(page.childNodes[page.childNodes.indexOf(page.querySelector("section.dex-hero")!) + 1]).toBe(columns[0]);
    const kinds = (column: FakeNode) => column.childNodes.map((n) => n.attributes.class.split(" ").find((c) => c.startsWith("dex-")));
    expect(kinds(columns[0]!)).toEqual(["dex-data", "dex-obtain-section"]);
    expect(kinds(columns[1]!)).toEqual(["dex-stats", "dex-defenses"]);
    for (const selector of ["section.dex-data", "section.dex-obtain-section", "section.dex-stats", "section.dex-defenses"]) {
      expect(page.querySelector(selector)!.attributes.class.split(" ")).not.toContain("battle-box-wide");
    }
    expect(page.querySelector("section.dex-family")!.parentNode).toBe(page);
    expect(page.querySelector("section.dex-recommendation")!.attributes.class.split(" ")).toContain("battle-box-wide");
  });

  test("AC-6: choosing another form with different types shows the profile of that form", async () => {
    withMega = true;
    const { container } = await openRowlet();
    expect(groups(container)["×2"]).toBe("FuegoHielo");

    act(() => typeInto(formSelect(container), "1"));
    await flush();

    expect(groups(container)).toEqual({ "×4": "Ninguna", "×2": "VenenoAcero", "×0.5": "Ninguna", "×0.25": "Ninguna", "×0": "Dragón" });
  });

  test("AC-7: the page boxes stack in one column below 900 px, and each column stacks its boxes", () => {
    const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
    const rule = (selector: string) => css.split("\n").find((line) => line.startsWith(`${selector} {`)) ?? "";
    expect(rule(".dex-column")).toMatch(/display: flex; flex-direction: column;/);
    expect(rule(".dex-column")).toContain("min-width: 0");
    const media = css.split("\n").find((line) => line.startsWith("@media (max-width: 900px)") && line.includes(".dex-detail")) ?? "";
    expect(media).toMatch(/\.dex-detail \{ grid-template-columns: 1fr;/);
  });
});

const pickCapture = (c: FakeNode, value: string) => act(() => typeInto(c.querySelector("select.dex-capture-filter")!, value));

describe("capture state of the Pokédex tab", () => {
  test("AC-6: cards and rows mark the caught species with accessible text and leave the others unmarked", () => {
    const { container } = mount();
    const cards = container.querySelectorAll("div.dex-card");
    const rowlet = cards.find((card) => card.querySelector("span.dex-name")!.text === "Rowlet")!;
    const flabebe = cards.find((card) => card.querySelector("span.dex-name")!.text === "Flabébé")!;
    expect(rowlet.querySelector("span.dex-caught")!.text).toContain("Capturado");
    expect(rowlet.attributes["aria-label"]).toBe("Ver los detalles de Rowlet (capturado)");
    expect(flabebe.querySelector("span.dex-caught")).toBeNull();
    expect(flabebe.attributes["aria-label"]).toBe("Ver los detalles de Flabébé");
    expect(flabebe.attributes.class).toContain("dex-missing");

    act(() => click(container, container.querySelector("button.dex-view-list")!));
    const rows = container.querySelectorAll("tr.dex-row");
    expect(rows.find((row) => row.querySelector("td.dex-name")!.text === "Pelipper")!.querySelector("span.dex-caught")!.text).toContain("Capturado");
    expect(rows.find((row) => row.querySelector("td.dex-name")!.text === "Gyarados")!.querySelector("span.dex-caught")).toBeNull();
    expect(container.querySelectorAll("span.dex-caught")).toHaveLength(2);
  });

  test("AC-4/AC-5: the selector defaults to All, shows only caught or only not caught species and combines with the other filters", () => {
    const { container } = mount();
    expect(container.querySelector("select.dex-capture-filter")!.querySelectorAll("option").map((o) => o.text)).toEqual(["Todos", "Capturados", "No capturados"]);
    expect(names(container)).toHaveLength(5);
    pickCapture(container, "caught");
    expect(names(container)).toEqual(["Rowlet", "Pelipper"]);
    search(container, "pel");
    expect(names(container)).toEqual(["Pelipper"]);
    search(container, "");
    pickCapture(container, "missing");
    expect(names(container)).toEqual(["Flabébé", "Gyarados", "Squirtle"]);
    addType(container, WATER.id);
    expect(names(container)).toEqual(["Gyarados", "Squirtle"]);
    pickCapture(container, "all");
    expect(names(container)).toEqual(["Pelipper", "Gyarados", "Squirtle"]);
  });

  test("AC-7: the capture filter survives opening a species and coming back, and the counter shows shown, total and caught", async () => {
    const { container } = mount();
    pickCapture(container, "missing");
    expect(container.querySelector("p.dex-count")!.text).toBe("3 de 5 Pokémon · 2 capturados");

    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    expect(container.querySelector("div.dex-detail")).not.toBeNull();
    act(() => click(container, container.querySelector("button.dex-back")!));

    expect(names(container)).toEqual(["Flabébé", "Gyarados", "Squirtle"]);
    expect(container.querySelector("p.dex-count")!.text).toBe("3 de 5 Pokémon · 2 capturados");
  });

  test("AC-8: when nothing is caught and the filter is Caught the existing empty message shows", () => {
    const { container } = mount("es", { ...dex, caughtCount: 0, entries: dex.entries.map((e) => ({ ...e, caught: false })) });
    pickCapture(container, "caught");
    expect(names(container)).toEqual([]);
    expect(container.querySelector("p.dex-empty")!.text).toContain("Ningún Pokémon coincide");
    expect(container.querySelector("ul.dex-cards")).toBeNull();
  });

  test("AC-2: when the query is invalidated after an edit the new caught flags are shown", async () => {
    const { container, client } = mount();
    expect(container.querySelectorAll("span.dex-caught")).toHaveLength(2);
    const updated: Pokedex = { ...dex, caughtCount: 3, entries: dex.entries.map((e) => (e.species === 130 ? { ...e, caught: true } : e)) };
    api.pokedex = (async () => updated) as typeof api.pokedex;

    await act(async () => { await client.invalidateQueries({ queryKey: ["pokedex", "s1"] }); });
    await flush();

    expect(container.querySelectorAll("span.dex-caught")).toHaveLength(3);
    expect(container.querySelector("p.dex-count")!.text).toBe("5 de 5 Pokémon · 3 capturados");
  });
});

describe("scroll position of the Pokédex tab", () => {
  test("AC-1: opening a species from a list scrolled to 1200 px scrolls the page to the top and shows the detail", async () => {
    const { container } = mount();
    scrollTo(1200);
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    expect(page().scrollY).toBe(0);
    expect(container.querySelector("div.dex-detail")).not.toBeNull();
  });

  test("AC-2: Back from the detail shows the list scrolled to 1200 px again", async () => {
    const { container } = mount();
    scrollTo(1200);
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    expect(page().scrollY).toBe(0);
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(page().scrollY).toBe(1200);
  });

  test("AC-3: Back from the loading state also restores 1200 px", async () => {
    const { container } = mount();
    api.pokedexDetail = (() => new Promise(() => {})) as typeof api.pokedexDetail;
    scrollTo(1200);
    act(() => click(container, container.querySelector("div.dex-card")!));
    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(page().scrollY).toBe(0);
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(container.querySelector("div.dex-card")).not.toBeNull();
    expect(page().scrollY).toBe(1200);
  });

  test("AC-4: filters, numbering, view and scroll survive opening with Enter and coming back", async () => {
    const { container } = mount();
    search(container, "r");
    addType(container, FLYING.id);
    act(() => typeInto(container.querySelector("select.dex-region-filter")!, "hoenn"));
    act(() => typeInto(container.querySelector("select.dex-capture-filter")!, "caught"));
    act(() => typeInto(container.querySelector("select.dex-mode")!, "national"));
    act(() => click(container, container.querySelector("button.dex-view-list")!));
    const before = names(container);
    expect(before).toEqual(["Pelipper"]);
    scrollTo(800);

    act(() => pressKey(container.querySelector("tr.dex-row")!, "Enter"));
    await flush();
    expect(container.querySelector("div.dex-detail")).not.toBeNull();
    expect(page().scrollY).toBe(0);
    act(() => click(container, container.querySelector("button.dex-back")!));

    expect(names(container)).toEqual(before);
    expect((container.querySelector("input.dex-query") as FakeNode & { value: string }).value).toBe("r");
    const chips = container.querySelectorAll("button.type-chip");
    expect(chips.length).toBe(1);
    expect(chips[0]!.text).toContain(FLYING.name);
    expect(container.querySelector("tr.dex-row")!.text).toContain("279");
    expect(container.querySelector("p.dex-count")!.text).toBe("1 de 5 Pokémon · 2 capturados");
    expect(container.querySelector("button.dex-view-list")!.attributes["aria-pressed"]).toBe("true");
    expect(page().scrollY).toBe(800);
  });

  test("AC-5: after scrolling again to 300 px, opening another species and coming Back restores 300 px, not 1200 px", async () => {
    const { container } = mount();
    scrollTo(1200);
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(page().scrollY).toBe(1200);

    scrollTo(300);
    act(() => click(container, container.querySelectorAll("div.dex-card")[1]!));
    await flush();
    expect(page().scrollY).toBe(0);
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(page().scrollY).toBe(300);
  });
});

describe("navigating the evolution family", () => {
  const member = (species: number, speciesName: string, form = 0, formName = ""): EvolutionMember =>
    ({ species, speciesName, form, formName, spriteKey: "unknown", evolutionLevel: null, conditions: [] });
  /** Rowlet, Gyarados (with a form) and Pelipper are in the dex; species 999 is not. */
  const family: EvolutionStage[] = [
    { stage: 0, members: [member(722, "Rowlet")] },
    { stage: 1, members: [member(130, "Gyarados", 1, "Mega"), member(999, "Missingno")] },
    { stage: 2, members: [member(279, "Pelipper")] },
  ];
  const familyNode = (c: FakeNode) => c.querySelector("section.dex-family")!;
  const memberButtons = (c: FakeNode) => familyNode(c).querySelectorAll("button.battle-family-member");
  const member_ = (c: FakeNode, title: string) => memberButtons(c).find((b) => b.attributes.title === title)!;

  async function openRowlet() {
    familyOverride = family;
    const mounted = mount();
    act(() => click(mounted.container, mounted.container.querySelector("div.dex-card")!));
    await flush();
    return mounted;
  }

  test("AC-2: every member in the Pokédex is a button titled with its name, only the current one is aria-pressed", async () => {
    const { container } = await openRowlet();
    expect(memberButtons(container).map((b) => [b.attributes.title, b.attributes["aria-pressed"]])).toEqual([
      ["Rowlet", "true"], ["Gyarados · Mega", "false"], ["Pelipper", "false"],
    ]);
  });

  test("AC-1: clicking a member requests its species and shows its page with it highlighted", async () => {
    const { container } = await openRowlet();
    expect(requested).toEqual([722]);
    act(() => click(container, member_(container, "Pelipper")));
    await flush();
    expect(requested).toEqual([722, 279]);
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Pelipper");
    expect(member_(container, "Pelipper").attributes["aria-pressed"]).toBe("true");
    expect(member_(container, "Rowlet").attributes["aria-pressed"]).toBe("false");
  });

  test("AC-1: the member of the opened species is the current one", async () => {
    familyOverride = [{ stage: 0, members: [member(279, "Pelipper"), member(722, "Rowlet")] }];
    const { container } = mount();
    act(() => click(container, container.querySelectorAll("div.dex-card")[1]!));
    await flush();
    expect(memberButtons(container).map((b) => [b.attributes.title, b.attributes["aria-pressed"]])).toEqual([
      ["Pelipper", "true"], ["Rowlet", "false"],
    ]);
  });

  test("AC-4: a member with a form opens the page of its species", async () => {
    const { container } = await openRowlet();
    act(() => click(container, member_(container, "Gyarados · Mega")));
    await flush();
    expect(requested).toEqual([722, 130]);
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Gyarados");
  });

  test("AC-3: a member outside the game's Pokédex is not a button and clicking it requests nothing", async () => {
    const { container } = await openRowlet();
    const missing = familyNode(container).querySelectorAll("div.battle-family-member").find((d) => d.text.includes("Missingno"))!;
    expect(missing).toBeDefined();
    expect(familyNode(container).querySelectorAll("button").some((b) => b.text.includes("Missingno"))).toBe(false);
    act(() => click(container, missing));
    await flush();
    expect(requested).toEqual([722]);
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Rowlet");
  });

  test("AC-5: after navigating through the family, Back returns to the list with search, type filter, numbering and view", async () => {
    familyOverride = family;
    const { container } = mount();
    search(container, "r");
    addType(container, FLYING.id);
    act(() => typeInto(container.querySelector("select.dex-mode")!, "national"));
    act(() => click(container, container.querySelector("button.dex-view-list")!));
    const before = names(container);
    expect(before).toEqual(["Gyarados", "Pelipper", "Rowlet"]);

    act(() => click(container, container.querySelector("tr.dex-row")!));
    await flush();
    act(() => click(container, member_(container, "Pelipper")));
    await flush();
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Pelipper");
    act(() => click(container, container.querySelector("button.dex-back")!));

    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(names(container)).toEqual(before);
    expect((container.querySelector("input.dex-query") as FakeNode & { value: string }).value).toBe("r");
    expect(container.querySelector("button.dex-view-list")!.attributes["aria-pressed"]).toBe("true");
    expect(container.querySelectorAll("td.dex-number").map((n) => n.text)).toEqual(["#130", "#279", "#722"]);
    expect(container.querySelector("button.type-chip")).not.toBeNull();
  });

  test("AC-6: while the clicked member's detail loads, the loading text and Back replace the previous page", async () => {
    const { container } = await openRowlet();
    held = { species: 279, release: () => {} };
    act(() => click(container, member_(container, "Pelipper")));
    await flush();
    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(container.querySelector("p.muted")!.text).toBe("Cargando el Pokédex…");
    expect(container.querySelector("button.dex-back")).not.toBeNull();

    await act(async () => { held!.release(); });
    await flush();
    expect(container.querySelector("div.dex-detail")!.querySelector("h2")!.text).toContain("Pelipper");
  });
});

describe("rutas de la página de especie", () => {
  test("AC-4: abrir una especie navega a /pokedex/{n} y el botón Atrás del navegador devuelve la lista con el mismo filtro y vista", async () => {
    const router = memoryRouter("/pokedex");
    const { container } = mount("es", dex, router);
    act(() => click(container, container.querySelector("button.dex-view-list")!));
    search(container, "flab");
    act(() => click(container, container.querySelector("tr.dex-row")!));
    await flush();
    expect(router.path()).toBe("/pokedex/669");
    expect(container.querySelector("div.dex-detail")).not.toBeNull();

    act(() => router.back());
    await flush();

    expect(router.path()).toBe("/pokedex");
    expect(names(container)).toEqual(["Flabébé"]);
    expect(container.querySelector("tr.dex-row")).not.toBeNull();
    expect(container.querySelector("div.dex-card")).toBeNull();
    expect(router.entries).toEqual(["/pokedex", "/pokedex/669"]);
  });

  test("AC-4: el botón Volver de la página vuelve con el historial cuando la entrada anterior es la lista", async () => {
    const router = memoryRouter("/pokedex");
    const { container } = mount("es", dex, router);
    act(() => click(container, container.querySelector("div.dex-card")!));
    await flush();
    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(router.path()).toBe("/pokedex");
    expect(router.entries).toEqual(["/pokedex", "/pokedex/722"]);
    expect(names(container)).toHaveLength(5);
  });

  test("AC-5: con la URL /pokedex/25 abierta directamente se muestra esa especie y su botón Volver navega a /pokedex", async () => {
    const router = memoryRouter("/pokedex/25");
    const { container } = mount("es", dex, router);
    await flush();
    expect(container.querySelector("div.dex-detail")).not.toBeNull();
    expect(container.querySelector("h2.dex-title, .dex-detail h2")?.text ?? container.text).toContain("Pikachu");

    act(() => click(container, container.querySelector("button.dex-back")!));
    expect(router.path()).toBe("/pokedex");
    expect(container.querySelector("div.dex-detail")).toBeNull();
    expect(names(container)).toHaveLength(5);
  });
});
