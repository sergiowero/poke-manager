import { describe, expect, test } from "bun:test";
import { formatRoute, gameFromSearch, parseRoute, pokedexEntryUrl } from "./routes";

describe("rutas del navegador", () => {
  test("AC-1: cada ruta válida se interpreta como su vista y vuelve a formatearse igual", () => {
    for (const path of ["/boxes", "/pokedex", "/battle", "/trainer", "/inventory", "/backups"]) {
      expect(parseRoute(path)).toEqual({ view: path.slice(1) as never, species: null });
      expect(formatRoute(parseRoute(path))).toBe(path);
    }
    expect(parseRoute("/pokedex/25")).toEqual({ view: "pokedex", species: 25 });
    expect(formatRoute(parseRoute("/pokedex/25"))).toBe("/pokedex/25");
  });

  test("AC-2: la raíz es la lista de partidas y las rutas desconocidas o mal formadas son las cajas", () => {
    expect(parseRoute("/")).toEqual({ view: null, species: null });
    expect(formatRoute({ view: null, species: null })).toBe("/");
    for (const path of ["/unknown", "/pokedex/abc", "/pokedex/0", "/pokedex/-3", "/pokedex/25/extra", "/boxes/3", "/pokedex/025"]) {
      expect(parseRoute(path)).toEqual({ view: "boxes", species: null });
    }
  });

  test("una barra final no cambia la vista", () => {
    expect(parseRoute("/pokedex/")).toEqual({ view: "pokedex", species: null });
    expect(parseRoute("/pokedex/25/")).toEqual({ view: "pokedex", species: 25 });
  });
});

describe("enlace a la entrada de la Pokédex", () => {
  test("AC-1: la URL lleva la especie sin ceros a la izquierda y el id de la partida", () => {
    expect(pokedexEntryUrl(25, "g1")).toBe("/pokedex/25?game=g1");
    expect(pokedexEntryUrl(1, "a b&c")).toBe("/pokedex/1?game=a%20b%26c");
  });

  test("AC-6: el parámetro game se lee de la query; sin él no hay partida", () => {
    expect(gameFromSearch("?game=g1")).toBe("g1");
    expect(gameFromSearch("?x=1&game=a%20b")).toBe("a b");
    expect(gameFromSearch("")).toBeNull();
    expect(gameFromSearch("?game=")).toBeNull();
    expect(gameFromSearch("?other=1")).toBeNull();
  });
});
