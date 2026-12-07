import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { ThemeId } from "../theme";
import { SettingsMenu, ThemePicker } from "./SettingsMenu";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const withI18n = (language: "es" | "en", node: React.ReactNode) => (
  <I18nContext.Provider value={makeI18n(language, async () => {})}>{node}</I18nContext.Provider>
);

describe("theme picker", () => {
  test("lists the seven themes by name, marks the chosen one and the default", () => {
    const html = renderToStaticMarkup(withI18n("es", <ThemePicker theme="ocean" onChange={() => {}} />));
    for (const name of ["Vitrina", "Poké Ball", "Azul Pokédex", "Océano", "Hoja", "Fuego", "Grafito"]) expect(html).toContain(name);
    expect(html.match(/role="radio"/g)).toHaveLength(7);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-checked="true"[^>]*theme-ocean/);
    expect(html).toContain("Predeterminado");
  });

  test("pressing a theme reports it", () => {
    const chosen: ThemeId[] = [];
    const container = fakeContainer();
    act(() => createRoot(container as never).render(withI18n("en", <ThemePicker theme="pokeball" onChange={(id) => chosen.push(id)} />)));
    const fire = container.querySelectorAll("button").find((b) => b.text.startsWith("Fire")) as FakeNode;
    act(() => click(container, fire));
    expect(chosen).toEqual(["fire"]);
  });
});

describe("settings menu", () => {
  test("the gear opens a panel with the language and the colour theme", () => {
    const container = fakeContainer();
    act(() => createRoot(container as never).render(withI18n("es", <SettingsMenu />)));
    expect(container.querySelector("div.settings-popover")).toBeNull();
    act(() => click(container, container.querySelector("button.settings-toggle") as FakeNode));
    const popover = container.querySelector("div.settings-popover") as FakeNode;
    expect(popover.text).toContain("Idioma");
    expect(popover.text).toContain("Tema de color");
    expect(popover.querySelector("select")).not.toBeNull();
    expect(popover.querySelectorAll("button.theme-option")).toHaveLength(7);
  });
});
