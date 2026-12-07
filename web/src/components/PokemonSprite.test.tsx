import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { click, fakeContainer, failToLoad, installFakeDom, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import { DEFAULT_SPRITE_STYLE, setSpriteStyle } from "../spriteStyle";
import { PokemonSprite } from "./common";
import { SettingsMenu } from "./SettingsMenu";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());
afterEach(() => setSpriteStyle(DEFAULT_SPRITE_STYLE, null));

const mount = (node: React.ReactNode) => {
  const container = fakeContainer();
  act(() => createRoot(container as never).render(
    <I18nContext.Provider value={makeI18n("es", async () => {})}>{node}</I18nContext.Provider>,
  ));
  return container;
};

describe("sprite de un Pokémon", () => {
  test("con el estilo HD pide el render HOME y no lo pixela", () => {
    const html = renderToStaticMarkup(<PokemonSprite spriteKey="aegislash" label="Aegislash" size={64} />);
    expect(html).toContain('src="/api/sprites/pokemon-hd/aegislash.png"');
    expect(html).toContain('class="sprite hd"');
  });

  test("con el estilo píxel pide el sprite Gen 5 pixelado", () => {
    setSpriteStyle("pixel", null);
    const html = renderToStaticMarkup(<PokemonSprite spriteKey="aegislash" label="Aegislash" size={64} />);
    expect(html).toContain('src="/api/sprites/pokemon/aegislash.png"');
    expect(html).toContain('class="sprite pixel"');
  });

  test("un retrato (hd) es HD aunque el estilo elegido sea píxel", () => {
    setSpriteStyle("pixel", null);
    const html = renderToStaticMarkup(<PokemonSprite spriteKey="aegislash" label="Aegislash" size={128} hd />);
    expect(html).toContain('src="/api/sprites/pokemon-hd/aegislash.png"');
  });

  test("si el render HD no carga se muestra el sprite píxel, y si tampoco, el marcador con el nombre", () => {
    const container = mount(<PokemonSprite spriteKey="aegislash" label="Aegislash" size={64} />);
    act(() => failToLoad(container.querySelector("img")!));
    expect(container.querySelector("img")!.attributes.src).toBe("/api/sprites/pokemon/aegislash.png");
    expect(container.querySelector("img")!.attributes.class).toBe("sprite pixel");
    act(() => failToLoad(container.querySelector("img")!));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("span.sprite-missing")!.text).toBe("Aeg");
  });

  test("una clave desconocida muestra el marcador sin pedir ninguna imagen", () => {
    const html = renderToStaticMarkup(<PokemonSprite spriteKey="unknown" label="Huevo" />);
    expect(html).not.toContain("<img");
    expect(html).toContain("sprite-missing");
  });
});

describe("ajustes: estilo de los sprites", () => {
  test("el menú ofrece HD y Píxel, marca el activo y al elegir otro cambia los sprites de la página", () => {
    const container = mount(<><SettingsMenu /><PokemonSprite spriteKey="aegislash" label="Aegislash" /></>);
    act(() => click(container, container.querySelector("button.settings-toggle") as FakeNode));
    const options = container.querySelectorAll("button.sprite-style-option");
    expect(options.map((o) => o.text)).toEqual(["HD (Pokémon HOME)", "Píxel (Gen 5)"]);
    expect(options.map((o) => o.attributes["aria-checked"])).toEqual(["true", "false"]);

    act(() => click(container, options[1]!));

    expect(container.querySelectorAll("button.sprite-style-option").map((o) => o.attributes["aria-checked"])).toEqual(["false", "true"]);
    expect(container.querySelector("img")!.attributes.src).toBe("/api/sprites/pokemon/aegislash.png");
  });
});
