import { describe, expect, test } from "bun:test";
import { browserRouter, memoryRouter, type HistoryWindow } from "./useRoute";

/** A window with a working history stack, whose back() fires popstate like a browser does. */
function fakeWindow(initial: string) {
  const split = (url: string) => { const at = url.indexOf("?"); return at < 0 ? { path: url, search: "" } : { path: url.slice(0, at), search: url.slice(at) }; };
  const entries: { path: string; search: string; state: unknown }[] = [{ ...split(initial), state: null }];
  let index = 0;
  const popstate = new Set<() => void>();
  const win: HistoryWindow = {
    location: { get pathname() { return entries[index].path; }, get search() { return entries[index].search; } } as { pathname: string; search: string },
    history: {
      get state() { return entries[index].state; },
      pushState: (state, _title, url) => { entries.splice(index + 1, Infinity, { ...split(url), state }); index++; },
      replaceState: (state, _title, url) => { entries[index] = { ...split(url), state }; },
      back: () => { index--; popstate.forEach((listener) => listener()); },
    },
    addEventListener: (_type, listener) => { popstate.add(listener); },
    removeEventListener: (_type, listener) => { popstate.delete(listener); },
  };
  return { win, entries: () => entries.map((entry) => entry.path), popstate };
}

describe("navegación sobre el historial del navegador", () => {
  test("push añade una entrada y recuerda de dónde se llegó; replace corrige la actual sin añadir", () => {
    const { win, entries } = fakeWindow("/boxes");
    const router = browserRouter(win);
    router.push("/pokedex");
    expect(router.path()).toBe("/pokedex");
    expect(router.previous()).toBe("/boxes");
    router.replace("/battle");
    expect(entries()).toEqual(["/boxes", "/battle"]);
    expect(router.previous()).toBe("/boxes");
  });

  test("avisa a los suscritos al navegar y con popstate, y deja de avisar al cancelar la suscripción", () => {
    const { win, popstate } = fakeWindow("/boxes");
    const router = browserRouter(win);
    let calls = 0;
    const unsubscribe = router.subscribe(() => calls++);
    router.push("/pokedex");
    router.back();
    expect(calls).toBe(2);
    expect(router.path()).toBe("/boxes");
    unsubscribe();
    expect(popstate.size).toBe(0);
    router.push("/battle");
    expect(calls).toBe(2);
  });

  test("la entrada abierta directamente no sabe de dónde viene", () => {
    expect(browserRouter(fakeWindow("/pokedex/25").win).previous()).toBeNull();
  });

  test("el historial en memoria se comporta igual: push trunca el futuro y back retrocede", () => {
    const router = memoryRouter("/");
    router.push("/boxes");
    router.push("/pokedex");
    router.back();
    router.push("/battle");
    expect(router.entries).toEqual(["/", "/boxes", "/battle"]);
    expect(router.previous()).toBe("/boxes");
  });
});

describe("parámetro de la URL", () => {
  test("AC-7: el router del navegador expone la query y replace con la ruta canónica la quita sin añadir entrada", () => {
    const { win, entries } = fakeWindow("/pokedex/25?game=g1");
    const router = browserRouter(win);
    expect(router.path()).toBe("/pokedex/25");
    expect(router.search()).toBe("?game=g1");
    router.replace(router.path());
    expect(router.search()).toBe("");
    expect(router.path()).toBe("/pokedex/25");
    expect(entries()).toEqual(["/pokedex/25"]);
  });

  test("AC-7: el router en memoria separa la query de la ruta y replace con la ruta canónica la quita sin añadir entrada", () => {
    const router = memoryRouter("/pokedex/25?game=g1");
    expect(router.path()).toBe("/pokedex/25");
    expect(router.search()).toBe("?game=g1");
    router.replace(router.path());
    expect(router.search()).toBe("");
    expect(router.entries).toEqual(["/pokedex/25"]);
  });

  test("AC-9: una URL sin query tiene la búsqueda vacía", () => {
    expect(browserRouter(fakeWindow("/pokedex/25").win).search()).toBe("");
    expect(memoryRouter("/boxes").search()).toBe("");
  });
});
