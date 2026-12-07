import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { catalogs, type Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Meta, PokemonDetail, PokemonEdit } from "../types";
import { StatsTab } from "./PokemonEditor";

const meta = {
  statNames: ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"],
  natures: [{ id: 0, name: "Fuerte", up: -1, down: -1 }],
  maxIv: 31,
  maxEv: 252,
  maxEvTotal: 510,
} as unknown as Meta;

const bulbasaur = {
  nature: 0,
  baseStats: [45, 49, 49, 65, 65, 45],
  stats: [20, 11, 11, 13, 13, 11],
  ivs: [31, 31, 31, 31, 31, 31],
  evs: [0, 0, 0, 0, 0, 0],
} as unknown as PokemonDetail;

const draw = (pk: PokemonDetail, draft: PokemonEdit = {}, language: Language = "es") =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <StatsTab pk={pk} meta={meta} draft={draft} patch={() => {}} />
    </I18nContext.Provider>,
  );

const totalRow = (html: string) => {
  const match = html.match(/<tr class="stats-sum-row">.*?<\/tr>/);
  if (!match) throw new Error("no hay fila de totales");
  return match[0];
};
const cells = (row: string) => [...row.matchAll(/<(t[hd])[^>]*>(.*?)<\/\1>/g)].map((m) => m[2]);

describe("pestaña Estadísticas: fila de totales", () => {
  test("tras las filas de estadísticas hay una fila Total con la suma de las estadísticas base y de las estadísticas", () => {
    const html = draw(bulbasaur);
    const body = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
    const rows = body.split("<tr").slice(1);
    expect(rows).toHaveLength(7);
    expect(rows[6]).toContain("stats-sum-row");
    const [label, base, , , total] = cells(totalRow(html));
    expect(label).toBe("Total");
    expect(base.endsWith("318")).toBe(true);
    expect(total).toBe("79");
  });

  test("las celdas de IV y EV de la fila Total no tienen campo ni valor", () => {
    const row = totalRow(draw(bulbasaur));
    expect(row).not.toContain("<input");
    const [, , iv, ev] = cells(row);
    expect(iv).toBe("");
    expect(ev).toBe("");
  });

  test("editar un IV o un EV sin aplicar no cambia los totales", () => {
    const before = totalRow(draw(bulbasaur));
    const draft: PokemonEdit = { ivs: [0, 0, 0, 0, 0, 0], evs: [252, 252, 6, 0, 0, 0] };
    expect(totalRow(draw(bulbasaur, draft))).toBe(before);
  });

  test("al cambiar de Pokémon o aplicar cambios los totales reflejan los nuevos datos", () => {
    const pikachu = { ...bulbasaur, baseStats: [35, 55, 40, 50, 50, 90], stats: [110, 75, 60, 70, 70, 110] } as PokemonDetail;
    const [, base, , , total] = cells(totalRow(draw(pikachu)));
    expect(base.endsWith("320")).toBe(true);
    expect(total).toBe("495");
  });

  test.each(["es", "en"] as const)("la etiqueta de la fila sale de la clave stats.sum en %s", (language) => {
    expect(catalogs[language]["stats.sum"]).toBe("Total");
    expect(cells(totalRow(draw(bulbasaur, {}, language)))[0]).toBe("Total");
  });
});

describe("pestaña Estadísticas: color de las barras base", () => {
  const fills = (html: string) => [...html.matchAll(/<span class="base-bar"><span class="([^"]*)" style="width:([\d.]+)%"/g)].map((m) => ({ tier: m[1], width: Number(m[2]) }));

  test("cada barra base lleva la clase de su nivel según su valor", () => {
    const pk = { ...bulbasaur, baseStats: [45, 80, 100, 130, 59, 120] } as PokemonDetail;
    expect(fills(draw(pk)).map((f) => f.tier)).toEqual(["dex-stat-low", "dex-stat-mid", "dex-stat-high", "dex-stat-top", "dex-stat-low", "dex-stat-top"]);
  });

  test("una estadística base por encima de 180 llena la barra al 100% con el nivel más alto", () => {
    const pk = { ...bulbasaur, baseStats: [255, 49, 49, 65, 65, 45] } as PokemonDetail;
    expect(fills(draw(pk))[0]).toEqual({ tier: "dex-stat-elite", width: 100 });
  });

  test("al cambiar de especie el color se deriva de los nuevos valores", () => {
    const pikachu = { ...bulbasaur, baseStats: [35, 55, 40, 50, 50, 90] } as PokemonDetail;
    expect(fills(draw(bulbasaur)).map((f) => f.tier)).not.toEqual(fills(draw(pikachu)).map((f) => f.tier));
    expect(fills(draw(pikachu))[5].tier).toBe("dex-stat-high");
  });

  test("la hoja de estilos hace que el color del nivel gane al color de acento de .base-bar", async () => {
    const css = await Bun.file(new URL("../styles.css", import.meta.url)).text();
    for (const tier of ["low", "mid", "high", "top"]) expect(css).toMatch(new RegExp(`\\.base-bar span\\.dex-stat-${tier}\\s*\\{\\s*background:`));
  });
});
