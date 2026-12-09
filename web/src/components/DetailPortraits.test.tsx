import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { api } from "../api";
import { fakeContainer, failToLoad, installFakeDom, type FakeNode } from "../fakeDom";
import { translate, type MessageKey, type Params } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import { DEFAULT_SPRITE_STYLE, setSpriteStyle } from "../spriteStyle";
import type { Matchup, Meta, PokedexDetail, PokemonDetail } from "../types";
import { BattleDetail } from "./BattleDetail";
import { PokedexDetailPage } from "./PokedexDetail";
import { PokemonEditor } from "./PokemonEditor";

/**
 * The large portraits of the detail views (Pokédex species page, editor header, battle target) follow the sprite style
 * chosen in Settings: pixel sprite in pixel style, HD render (with pixel fallback) in HD style.
 */

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());
afterEach(() => setSpriteStyle(DEFAULT_SPRITE_STYLE, null));

const statNames = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"];
const t = (key: MessageKey, params?: Params) => translate("es", key, params);
const withI18n = (node: ReactNode) => <I18nContext.Provider value={makeI18n("es", async () => {})}>{node}</I18nContext.Provider>;

const dexDetail = {
  species: 6, name: "Charizard", spriteKey: "charizard", types: [], description: null, region: "kanto", regionName: "Kanto",
  nationalNumber: 6, numbers: [], baseStats: [78, 84, 78, 109, 85, 100], forms: [{ form: 0, name: "Normal", spriteKey: "charizard" }],
  form: 0, formName: "", level: 50, statRanges: [], defenses: [], obtain: [], family: [], helpUrl: "",
  recommendation: { role: "special", nature: 0, natureName: "Fuerte", upStat: 0, downStat: 1, evs: [0, 0, 0, 0, 0, 0], moves: [] },
} as unknown as PokedexDetail;

const dexPage = () => (
  <PokedexDetailPage detail={dexDetail} statNames={statNames} level={50} onLevelChange={() => {}} onFormChange={() => {}} onBack={() => {}} />
);

const heroImage = (html: string) => html.match(/<section class="[^"]*dex-hero[^"]*"[^>]*><img [^>]*>/)?.[0] ?? "";

const matchup = {
  target: {
    species: 37, speciesName: "Vulpix", form: 1, formName: "Alola", spriteKey: "vulpix-alola", level: 50, types: [],
    baseStats: [38, 41, 40, 50, 65, 65], statRanges: Array.from({ length: 6 }, () => ({ min: 10, max: 20 })),
    forms: [{ form: 0, name: "Normal" }, { form: 1, name: "Alola" }], family: [], defenses: [],
  },
  ranking: [],
} as unknown as Matchup;

const battleTargetImage = () => {
  const html = renderToStaticMarkup(withI18n(
    BattleDetail({ data: matchup, statNames, level: 50, onLevelChange: () => {}, onSelect: () => {}, gameId: "g1", t }),
  ));
  return html.match(/<div class="battle-target"><a class="battle-target-link"[^>]*><img [^>]*>/)?.[0] ?? "";
};

const meta = { species: [], types: [], heldItems: [], natures: [], statNames: [], maxNicknameLength: 12 } as unknown as Meta;
const pokemon = {
  summary: { species: 4, form: 0, speciesName: "Charmander", spriteKey: "charmander", nickname: "", level: 5, gender: 0, isShiny: false, isEgg: false, heldItem: 0, heldItemName: "" },
  types: [], nature: 0, abilityIndex: 0, abilityName: "", friendship: 70, exp: 0,
  ivs: [0, 0, 0, 0, 0, 0], evs: [0, 0, 0, 0, 0, 0], stats: [20, 10, 10, 10, 10, 10], baseStats: [39, 52, 43, 60, 50, 65],
  moves: [], relearnMoves: [], learnset: [], legality: { valid: true, report: "", encounter: "" },
  options: { forms: [], abilities: [], genders: [] }, family: [],
} as unknown as PokemonDetail;

/** Mounts the editor on a loaded Pokémon and returns the image in its header. */
async function editorHeaderImage(): Promise<FakeNode> {
  const original = api.pokemon;
  api.pokemon = async () => pokemon;
  try {
    const view = fakeContainer();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      createRoot(view as never).render(
        <QueryClientProvider client={client}>
          {withI18n(<PokemonEditor saveId="s" meta={meta} loc={{ kind: "box", box: 0, slot: 0 }} tab="main" onTabChange={() => {}} onChanged={() => {}} />)}
        </QueryClientProvider>,
      );
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    return view.querySelector("header")!.querySelector("img")!;
  } finally {
    api.pokemon = original;
  }
}

describe("retratos de los detalles en estilo píxel", () => {
  test("AC-1: la ficha del Pokédex muestra el sprite píxel en la cabecera", () => {
    setSpriteStyle("pixel", null);
    const image = heroImage(renderToStaticMarkup(withI18n(dexPage())));
    expect(image).toContain('src="/api/sprites/pokemon/charizard.png"');
    expect(image).toContain('class="sprite pixel"');
  });

  test("AC-2: la cabecera del editor de un Pokémon muestra el sprite píxel", async () => {
    setSpriteStyle("pixel", null);
    const image = await editorHeaderImage();
    expect(image.attributes.src).toBe("/api/sprites/pokemon/charmander.png");
    expect(image.attributes.class).toBe("sprite pixel");
  });

  test("AC-3: el retrato del rival en el detalle de combate muestra el sprite píxel", () => {
    setSpriteStyle("pixel", null);
    const image = battleTargetImage();
    expect(image).toContain('src="/api/sprites/pokemon/vulpix-alola.png"');
    expect(image).toContain('class="sprite pixel"');
  });
});

describe("retratos de los detalles en estilo HD", () => {
  test("AC-4: la ficha del Pokédex muestra el render HD", () => {
    const image = heroImage(renderToStaticMarkup(withI18n(dexPage())));
    expect(image).toContain('src="/api/sprites/pokemon-hd/charizard.png"');
    expect(image).toContain('class="sprite hd"');
  });

  test("AC-4: la cabecera del editor muestra el render HD y, si no carga, el sprite píxel", async () => {
    const image = await editorHeaderImage();
    expect(image.attributes.src).toBe("/api/sprites/pokemon-hd/charmander.png");
    act(() => failToLoad(image));
    expect(image.attributes.src).toBe("/api/sprites/pokemon/charmander.png");
    expect(image.attributes.class).toBe("sprite pixel");
  });

  test("AC-4: el retrato del rival muestra el render HD", () => {
    const image = battleTargetImage();
    expect(image).toContain('src="/api/sprites/pokemon-hd/vulpix-alola.png"');
    expect(image).toContain('class="sprite hd"');
  });
});

describe("cambiar el estilo con un detalle abierto", () => {
  test("AC-5: pasar de HD a píxel redibuja el retrato del Pokédex sin recargar", () => {
    const view = fakeContainer();
    act(() => createRoot(view as never).render(withI18n(dexPage())));
    const hero = () => view.querySelector("section")!.querySelector("img")!;
    expect(hero().attributes.src).toBe("/api/sprites/pokemon-hd/charizard.png");

    act(() => setSpriteStyle("pixel", null));

    expect(hero().attributes.src).toBe("/api/sprites/pokemon/charizard.png");
    expect(hero().attributes.class).toBe("sprite pixel");
  });
});
