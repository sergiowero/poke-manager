import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { click, fakeContainer, installFakeDom, type FakeNode } from "../fakeDom";
import { translate, type Language } from "../i18n";
import { CopyNameButton } from "./CopyNameButton";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const realSetTimeout = globalThis.setTimeout;
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
  else delete (globalThis as Record<string, unknown>).navigator;
  globalThis.setTimeout = realSetTimeout;
});

const setClipboard = (clipboard: unknown) =>
  Object.defineProperty(globalThis, "navigator", { value: { clipboard }, configurable: true, writable: true });

const tIn = (language: Language) => (key: string, params?: Record<string, string | number>) => translate(language, key, params);

/** Mounts the button; `timers` collects the callbacks scheduled with setTimeout so a test can fire them. */
const mount = (language: Language = "es", formName = "Alola") => {
  const timers: { callback: () => void; ms: number }[] = [];
  globalThis.setTimeout = ((callback: () => void, ms: number) => { timers.push({ callback, ms }); return timers.length; }) as never;
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => root.render(<CopyNameButton speciesName="Vulpix" formName={formName} t={tIn(language)} />));
  const button = () => container.querySelector("button") as FakeNode;
  return { container, button, timers };
};

const flush = () => act(async () => { await Promise.resolve(); });

describe("copy name button", () => {
  test("copies 'Species · Form' and shows the copied state for about 1.5 s", async () => {
    const written: string[] = [];
    setClipboard({ writeText: async (text: string) => { written.push(text); } });
    const view = mount();
    expect(view.button().getAttribute("data-state")).toBe("idle");

    act(() => click(view.container, view.button()));
    await flush();

    expect(written).toEqual(["Vulpix · Alola"]);
    expect(view.button().getAttribute("data-state")).toBe("copied");
    expect(view.button().getAttribute("aria-label")).toBe("¡Nombre copiado!");
    expect(view.timers.at(-1)?.ms).toBe(1500);

    act(() => view.timers.at(-1)!.callback());
    expect(view.button().getAttribute("data-state")).toBe("idle");
    expect(view.button().getAttribute("aria-label")).toBe("Copiar el nombre de Vulpix · Alola");
  });

  test("without navigator.clipboard nothing escapes and the button shows the failure state", async () => {
    setClipboard(undefined);
    const view = mount();

    act(() => click(view.container, view.button()));
    await flush();

    expect(view.button().getAttribute("data-state")).toBe("failed");
    expect(view.button().getAttribute("aria-label")).toBe("No se pudo copiar");
  });

  test("when writeText rejects nothing escapes and the button shows the failure state", async () => {
    setClipboard({ writeText: () => Promise.reject(new Error("denied")) });
    const view = mount();

    act(() => click(view.container, view.button()));
    await flush();

    expect(view.button().getAttribute("data-state")).toBe("failed");
  });

  test("when writeText throws synchronously the button shows the failure state", async () => {
    setClipboard({ writeText: () => { throw new Error("denied"); } });
    const view = mount();

    act(() => click(view.container, view.button()));
    await flush();

    expect(view.button().getAttribute("data-state")).toBe("failed");
  });

  test("in English the label and title are in English and name the shown species and form", () => {
    const html = renderToStaticMarkup(<CopyNameButton speciesName="Vulpix" formName="Alola" t={tIn("en")} />);
    expect(html).toContain('aria-label="Copy the name of Vulpix · Alola"');
    expect(html).toContain('title="Copy the name of Vulpix · Alola"');
    expect(html).not.toContain("Copiar");
  });

  test("in Spanish the label and title are in Spanish; without a form only the species is named", () => {
    const html = renderToStaticMarkup(<CopyNameButton speciesName="Bulbasaur" formName="" t={tIn("es")} />);
    expect(html).toContain('aria-label="Copiar el nombre de Bulbasaur"');
    expect(html).toContain('title="Copiar el nombre de Bulbasaur"');
  });

  test("it is a button of type button that is not part of a form submit", () => {
    expect(renderToStaticMarkup(<CopyNameButton speciesName="Mew" t={tIn("es")} />)).toContain('type="button"');
  });
});
