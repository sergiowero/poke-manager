import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { PokedexDetail } from "../types";
import { PokedexDetailPage } from "./PokedexDetail";

const detail = {
  species: 1, name: "Prueba", spriteKey: "unknown", types: [], description: null, region: "kanto", regionName: "Kanto",
  nationalNumber: 1, numbers: [], baseStats: [45, 80, 100, 130, 59, 255], forms: [{ form: 0, name: "Normal", spriteKey: "unknown" }],
  form: 0, formName: "", level: 50, statRanges: [], defenses: [], obtain: [], family: [], helpUrl: "",
  recommendation: { role: "physical", nature: 0, natureName: "Fuerte", upStat: 0, downStat: 1, evs: [0, 0, 0, 0, 0, 0], moves: [] },
} as unknown as PokedexDetail;

const draw = () =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n("es", async () => {})}>
      <PokedexDetailPage detail={detail} statNames={["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"]} level={50}
        onLevelChange={() => {}} onFormChange={() => {}} onBack={() => {}} />
    </I18nContext.Provider>,
  );

describe("página de especie del Pokédex: barras de estadísticas base", () => {
  test("cada barra usa la clase de nivel del ayudante compartido y no pasa del 100%", () => {
    const fills = [...draw().matchAll(/class="dex-stat-fill (dex-stat-\w+)" style="width:([\d.]+)%"/g)].map((m) => ({ tier: m[1], width: Number(m[2]) }));
    expect(fills.map((f) => f.tier)).toEqual(["dex-stat-low", "dex-stat-mid", "dex-stat-high", "dex-stat-top", "dex-stat-low", "dex-stat-elite"]);
    expect(fills[5]!.width).toBe(100);
  });
});
