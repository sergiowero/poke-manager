import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { translate, type Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { ItemSlot, Matchup, MatchupEntry, Meta, MoveOption, PokemonDetail, Pouch } from "../types";
import { BattleDetail } from "./BattleDetail";
import { HelpLink, Picker, type PickerOption } from "./common";
import { LearnsetView } from "./Learnset";
import { NO_FILTER } from "../learnsetFilter";
import { MoveCard } from "./MoveCard";
import { MoveRow } from "./MoveRow";
import { MoveSelector } from "./MoveSelector";
import { PouchEditor } from "./OtherViews";
import { MainTab } from "./PokemonEditor";

const DESC = "Embiste con todo el cuerpo.";
const DESC_EN = "A physical attack in which the user charges and slams into the target.";

const inI18n = (language: Language, node: React.ReactNode) =>
  <I18nContext.Provider value={makeI18n(language, async () => {})}>{node}</I18nContext.Provider>;

/** The tag of the first element in `html` that contains `marker`, so its attributes can be read. */
const tagWith = (html: string, marker: string) => {
  const at = html.indexOf(marker);
  expect(at).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf("<", at), html.indexOf(">", at) + 1);
};
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const decode = (value: string | undefined) => value?.replaceAll("&#x27;", "'").replaceAll("&amp;", "&");

const card = { name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1 as const, power: 40, accuracy: 100 };

describe("tooltip de un movimiento en MoveCard y MoveRow", () => {
  const row = (description: string | null | undefined, language: Language = "es") =>
    renderToStaticMarkup(inI18n(language, <ul><MoveRow move={33} helpUrl="https://help/33" lead="Nv. 1" equipped={false} onEquip={() => {}} {...card} description={description} /></ul>));

  test("con descripción el nombre tiene title igual a la descripción y el enlace conserva su href y suma la descripción a su title", () => {
    const html = row(DESC);
    expect(attr(tagWith(html, 'class="move-card-name"'), "title")).toBe(DESC);
    const link = tagWith(html, 'class="help-link"');
    expect(attr(link, "href")).toBe("https://help/33");
    const title = attr(link, "title")!;
    expect(title.startsWith(DESC)).toBe(true);
    expect(title).toContain("Ver Placaje en Dittobase");
  });

  test("sin descripción el nombre no lleva title y el enlace conserva su title de siempre", () => {
    for (const description of [null, undefined, ""]) {
      const html = row(description);
      expect(tagWith(html, 'class="move-card-name"')).not.toContain("title");
      const link = tagWith(html, 'class="help-link"');
      expect(attr(link, "title")).toBe("Ver Placaje en Dittobase");
      expect(attr(link, "href")).toBe("https://help/33");
    }
  });

  test("al cambiar el idioma los tooltips muestran la descripción en inglés", () => {
    const html = row(DESC_EN, "en");
    expect(attr(tagWith(html, 'class="move-card-name"'), "title")).toBe(DESC_EN);
    expect(attr(tagWith(html, 'class="help-link"'), "title")).toBe(`${DESC_EN}\nView Placaje on Dittobase`);
  });

  test("la ficha compacta también muestra la descripción en el nombre", () => {
    const html = renderToStaticMarkup(inI18n("es", <MoveCard move={{ ...card, description: DESC }} variant="compact" />));
    expect(attr(tagWith(html, 'class="move-card-name"'), "title")).toBe(DESC);
  });
});

describe("tooltip de los aprendibles del Learnset", () => {
  test("cada fila por nivel y por MT lleva la descripción de su movimiento", () => {
    const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate("es", key, params);
    const base = { name: "Placaje", type: 0, typeName: "Normal", pp: 35, category: 1 as const, power: 40, accuracy: 100, helpUrl: "https://help/33" };
    const learnset = {
      levelUp: [{ ...base, level: 1, move: 33, description: DESC }],
      machines: [{ ...base, kind: "TM" as const, number: 1, move: 34, name: "Golpe", description: "Otro texto." }],
    };
    const html = renderToStaticMarkup(
      inI18n("es", <LearnsetView learnset={learnset} level={5} moves={[0, 0, 0, 0]} ppUps={[0, 0, 0, 0]} moveName={() => ""} onEquip={() => {}} t={t} choosing={null} onPress={() => {}} onReplace={() => {}} onCancel={() => {}} filter={NO_FILTER} onFilterChange={() => {}} />),
    );
    expect(html).toContain(`title="${DESC}"`);
    expect(html).toContain('title="Otro texto."');
  });
});

describe("tooltip de MoveSelector", () => {
  let restore = () => {};
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());

  const move = (id: number, name: string, description: string | null): MoveOption =>
    ({ id, name, type: 0, typeName: "Normal", pp: 35, category: 1, power: 40, accuracy: 100, helpUrl: `https://help/${id}`, description });

  test("el valor elegido y cada opción muestran la descripción; sin descripción no hay title en el nombre y el enlace queda como hoy", () => {
    const container = fakeContainer();
    const root = createRoot(container as never);
    act(() => {
      root.render(inI18n("es", <MoveSelector moves={[move(33, "Placaje", DESC), move(34, "Golpe", null)]} value={33} ariaLabel="Movimiento 1" onChange={() => {}} />));
    });
    const names = () => container.querySelectorAll("span").filter((s) => (s.getAttribute("class") ?? "").includes("move-card-name"));
    expect(names()[0].getAttribute("title")).toBe(DESC);
    act(() => click(container, container.querySelector("button") as FakeNode));
    const options = container.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option");
    const [first, second] = options;
    const nameOf = (li: FakeNode) => li.querySelectorAll("span").find((s) => (s.getAttribute("class") ?? "").includes("move-card-name"))!;
    expect(nameOf(first).getAttribute("title")).toBe(DESC);
    expect(first.querySelector("a")?.getAttribute("title")).toBe(`${DESC}\nVer Placaje en Dittobase`);
    expect(first.querySelector("a")?.getAttribute("href")).toBe("https://help/33");
    expect(nameOf(second).getAttribute("title")).toBeNull();
    expect(second.querySelector("a")?.getAttribute("title")).toBe("Ver Golpe en Dittobase");
    act(() => root.unmount());
  });
});

describe("tooltip de las opciones del Picker", () => {
  let restore = () => {};
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());

  const options: PickerOption[] = [
    { id: 234, name: "Restos", helpUrl: "https://help/234", description: "Restaura PS poco a poco." },
    { id: 1, name: "Bola", helpUrl: "https://help/1" },
  ];

  test("con descripción nombre y enlace la muestran; sin ella el enlace conserva «Ver {nombre} en Dittobase»", () => {
    const container = fakeContainer();
    const root = createRoot(container as never);
    act(() => { root.render(inI18n("es", <Picker options={options} value={234} ariaLabel="Objeto" onChange={() => {}} />)); });
    const nameOf = (node: FakeNode) => node.querySelectorAll("span").find((s) => s.getAttribute("class") === "picker-name")!;
    expect(nameOf(container.querySelector("button") as FakeNode).getAttribute("title")).toBe("Restaura PS poco a poco.");
    act(() => click(container, container.querySelector("button") as FakeNode));
    const [first, second] = container.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option");
    expect(nameOf(first).getAttribute("title")).toBe("Restaura PS poco a poco.");
    expect(first.querySelector("a")?.getAttribute("title")).toBe("Restaura PS poco a poco.\nVer Restos en Dittobase");
    expect(first.querySelector("a")?.getAttribute("href")).toBe("https://help/234");
    expect(nameOf(second).getAttribute("title")).toBe("Bola");
    expect(second.querySelector("a")?.getAttribute("title")).toBe("Ver Bola en Dittobase");
    act(() => root.unmount());
  });
});

describe("tooltip del enlace de Dittobase", () => {
  test("sin descripción conserva su title y con ella lo antepone", () => {
    const plain = renderToStaticMarkup(inI18n("es", <HelpLink url="https://x" label="?" title="Ver X en Dittobase" />));
    expect(attr(tagWith(plain, 'class="help-link"'), "title")).toBe("Ver X en Dittobase");
    const described = renderToStaticMarkup(inI18n("es", <HelpLink url="https://x" label="?" title="Ver X en Dittobase" description="Texto." />));
    expect(attr(tagWith(described, 'class="help-link"'), "title")).toBe("Texto.\nVer X en Dittobase");
  });
});

describe("tooltip de la mochila", () => {
  const slot = (item: number, name: string, description: string | null): ItemSlot =>
    ({ item, name, spriteKey: "k", count: 1, maxCount: 99, helpUrl: `https://help/${item}`, description });
  const pouch = (items: ItemSlot[]): Pouch => ({ type: "items", name: "Objetos", capacity: 10, items, legalItems: [] });
  const draw = (items: ItemSlot[]) =>
    renderToStaticMarkup(inI18n("es", <PouchEditor saveId="s" pouch={pouch(items)} onSaved={async () => {}} />));

  test("el nombre del objeto muestra su descripción y su enlace de Dittobase la suma", () => {
    const html = draw([slot(234, "Restos", "Restaura PS poco a poco.")]);
    expect(tagWith(html, ">Restos</span>")).toContain('title="Restaura PS poco a poco."');
    const link = tagWith(html, 'class="help-link"');
    expect(attr(link, "href")).toBe("https://help/234");
    expect(attr(link, "title")).toBe("Restaura PS poco a poco.\nVer Restos en Dittobase");
  });

  test("un objeto sin descripción no tiene title en el nombre y su enlace queda como hoy", () => {
    const html = draw([slot(1, "Bola", null)]);
    expect(tagWith(html, ">Bola</span>")).not.toContain("title");
    expect(attr(tagWith(html, 'class="help-link"'), "title")).toBe("Ver Bola en Dittobase");
  });
});

describe("tooltip del objeto equipado y la habilidad en el editor", () => {
  const meta = {
    heldItems: [{ id: 234, name: "Restos", spriteKey: "k", maxCount: 1, helpUrl: "https://help/i", description: "Restaura PS poco a poco." }],
    natures: [], statNames: [], maxNicknameLength: 12,
  } as unknown as Meta;
  const pk = (over: Partial<PokemonDetail>) => ({
    summary: { species: 1, form: 0, speciesName: "Bulbasaur", nickname: "", level: 20, gender: 0, isShiny: false, isEgg: false, heldItem: 234, heldItemName: "Restos" },
    nature: 0, abilityIndex: 0, abilityName: "Espesura", abilityHelpUrl: "https://help/a", itemHelpUrl: "https://help/i",
    abilityDescription: "Potencia los de tipo Planta.", itemDescription: "Restaura PS poco a poco.",
    friendship: 70,
    options: { forms: [], genders: [], abilities: [
      { index: 0, ability: 65, name: "Espesura", hidden: false, description: "Potencia los de tipo Planta." },
      { index: 2, ability: 34, name: "Clorofila", hidden: true, description: "Sube la Velocidad cuando hace sol." },
    ] },
    family: [], ...over,
  }) as unknown as PokemonDetail;
  const draw = (detail: PokemonDetail, draft = {}) =>
    renderToStaticMarkup(inI18n("es", <MainTab pk={detail} meta={meta} draft={draft} patch={() => {}} applyNow={() => {}} speciesOptions={[]} busy={false} />));

  test("la habilidad muestra su descripción en el selector, en cada opción y en su enlace", () => {
    const html = draw(pk({}));
    expect(html).toContain('<select title="Potencia los de tipo Planta."');
    expect(html).toContain('title="Sube la Velocidad cuando hace sol."');
    expect(html).toContain("Potencia los de tipo Planta.\nVer Espesura en Dittobase");
  });

  test("el selector sigue la habilidad del borrador", () => {
    expect(draw(pk({}), { abilityIndex: 2 })).toContain('<select title="Sube la Velocidad cuando hace sol."');
  });

  test("el objeto equipado muestra su descripción en el nombre elegido y en su enlace", () => {
    const html = draw(pk({}));
    expect(html).toContain('<span class="picker-name" title="Restaura PS poco a poco.">Restos</span>');
    expect(html).toContain("Restaura PS poco a poco.\nVer Restos en Dittobase");
    expect(attr(tagWith(html, 'href="https://help/i"'), "href")).toBe("https://help/i");
  });

  test("sin objeto equipado ni descripción no hay tooltips vacíos y el enlace queda como hoy", () => {
    const html = draw(pk({
      summary: { species: 1, form: 0, speciesName: "Bulbasaur", nickname: "", level: 20, gender: 0, isShiny: false, isEgg: false, heldItem: 0, heldItemName: "" },
      itemDescription: null, itemHelpUrl: null, abilityDescription: null,
      options: { forms: [], genders: [], abilities: [{ index: 0, ability: 65, name: "Espesura", hidden: false, description: null }] },
    } as Partial<PokemonDetail>));
    expect(html).not.toContain('title=""');
    expect(html).toContain('title="Ver Espesura en Dittobase"');
    expect(html).toContain("<select><option");
  });
});

describe("tooltip del mejor movimiento en Combate", () => {
  const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate("es", key, params);
  const entry = (description: string | null): MatchupEntry => ({
    slot: 0, species: 25, speciesName: "Pikachu", form: 0, nickname: "", spriteKey: "unknown", level: 50, stats: [100, 100, 100, 100, 100, 100], types: [],
    bestMove: { move: 33, name: "Placaje", type: 0, typeName: "Normal", category: 1, power: 40, accuracy: 100, stab: false, effectiveness: 1, score: 1, description },
    offenseScore: 1, defenseFactor: 1, score: 1, tier: "neutral",
  }) as MatchupEntry;
  const data = (ranking: MatchupEntry[]) => ({
    target: { species: 1, speciesName: "Bulbasaur", form: 0, formName: "", spriteKey: "unknown", level: 50, types: [], baseStats: [0, 0, 0, 0, 0, 0], statRanges: Array.from({ length: 6 }, () => ({ min: 1, max: 2 })), forms: [], family: [], defenses: [] },
    ranking,
  }) as unknown as Matchup;
  const draw = (ranking: MatchupEntry[]) =>
    renderToStaticMarkup(<BattleDetail data={data(ranking)} statNames={["PS", "At", "De", "AE", "DE", "Ve"]} level={50} onLevelChange={() => {}} onSelect={() => {}} t={t} />);

  test("el nombre del mejor movimiento muestra la descripción como tooltip", () => {
    const html = draw([entry(DESC)]);
    expect(tagWith(html, ">Placaje</span>")).toContain(`title="${DESC}"`);
  });

  test("sin descripción el nombre no lleva title", () => {
    expect(tagWith(draw([entry(null)]), ">Placaje</span>")).not.toContain("title");
  });
});
