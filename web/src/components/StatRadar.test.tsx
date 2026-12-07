import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { PokedexDetail } from "../types";
import { PokedexDetailPage } from "./PokedexDetail";
import { RADAR_ORDER, StatRadar, radarPoint } from "./StatRadar";
import { WeaknessChips } from "./WeaknessChips";

const names = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"];
const t = makeI18n("es", async () => {}).t;

describe("radar de estadísticas base", () => {
  const aegislash = [60, 50, 150, 50, 150, 60];
  const html = renderToStaticMarkup(<StatRadar values={aegislash} names={names} totalLabel="Total" label="Estadísticas base" />);

  test("es una sola imagen accesible con su etiqueta", () => {
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Estadísticas base"');
  });

  test("recorre el hexágono en el sentido de las agujas: PS, Ataque, Defensa, Velocidad, Def. Esp., At. Esp.", () => {
    expect(RADAR_ORDER.map((stat) => names[stat])).toEqual(["PS", "Ataque", "Defensa", "Velocidad", "Def. Esp.", "At. Esp."]);
    const labels = [...html.matchAll(/class="stat-radar-name">([^<]+)</g)].map((m) => m[1]);
    expect(labels).toEqual(["PS", "Ataque", "Defensa", "Velocidad", "Def. Esp.", "At. Esp."]);
  });

  test("el total va en el centro", () => {
    expect(html).toContain('class="stat-radar-total" aria-hidden="true">520<');
  });

  test("cada punto lleva el color del nivel de su estadística", () => {
    const dots = [...html.matchAll(/class="stat-radar-dot (dex-stat-\w+)"/g)].map((m) => m[1]);
    expect(dots).toEqual(["dex-stat-mid", "dex-stat-low", "dex-stat-elite", "dex-stat-mid", "dex-stat-elite", "dex-stat-low"]);
  });

  test("la primera esquina está arriba y una estadística de 180 o más llega al borde", () => {
    const [x, y] = radarPoint(0, 1);
    expect(x).toBeCloseTo(130);
    expect(y).toBeLessThan(124);
    const full = renderToStaticMarkup(<StatRadar values={[255, 0, 0, 0, 0, 0]} names={names} totalLabel="Total" label="x" />);
    const shape = /class="stat-radar-shape" points="([^"]+)"/.exec(full)![1]!.split(" ")[0];
    expect(shape).toBe(radarPoint(0, 1).map((n) => n.toFixed(1)).join(","));
  });
});

describe("chips de debilidades del hero", () => {
  const defenses = [
    { type: 9, name: "Fuego", multiplier: 2 },
    { type: 4, name: "Tierra", multiplier: 4 },
    { type: 10, name: "Agua", multiplier: 0.5 },
    { type: 0, name: "Normal", multiplier: 0 },
  ];

  test("lista las debilidades de mayor a menor con su multiplicador y luego las inmunidades", () => {
    const html = renderToStaticMarkup(<WeaknessChips defenses={defenses} t={t} />);
    const chips = [...html.matchAll(/class="weak-chip type-(\d+)">([^<]+)<b class="([^"]+)">([^<]+)</g)].map((m) => [m[2], m[4], m[3]]);
    expect(chips).toEqual([
      ["Tierra", "×4", "weak-chip-factor x4"],
      ["Fuego", "×2", "weak-chip-factor"],
      ["Normal", "×0", "weak-chip-factor x0"],
    ]);
    expect(html).toContain("Débil a");
    expect(html).toContain("Inmune a");
    expect(html).not.toContain("Agua");
  });

  test("sin debilidades ni inmunidades no dibuja nada", () => {
    expect(renderToStaticMarkup(<WeaknessChips defenses={[{ type: 10, name: "Agua", multiplier: 0.5 }]} t={t} />)).toBe("");
  });
});

describe("página de especie: hero y recomendación", () => {
  const detail = {
    species: 681, name: "Aegislash", spriteKey: "aegislash", types: [{ id: 8, name: "Acero" }, { id: 7, name: "Fantasma" }],
    description: null, region: "kalos", regionName: "Kalos", nationalNumber: 681, numbers: [], baseStats: [60, 50, 150, 50, 150, 60],
    forms: [{ form: 0, name: "Escudo", spriteKey: "aegislash" }], form: 0, formName: "", level: 50, statRanges: [],
    defenses: [{ type: 4, name: "Tierra", multiplier: 2 }], obtain: [], family: [], helpUrl: "",
    recommendation: { role: "physical", nature: 0, natureName: "Firme", upStat: 1, downStat: 3, evs: [252, 252, 0, 0, 0, 6], moves: [] },
  } as unknown as PokedexDetail;
  const html = renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n("es", async () => {})}>
      <PokedexDetailPage detail={detail} statNames={names} level={50} onLevelChange={() => {}} onFormChange={() => {}} onBack={() => {}} />
    </I18nContext.Provider>,
  );

  test("el hero lleva el halo de su primer tipo, el radar etiquetado con cada valor y las debilidades", () => {
    expect(html).toContain('class="battle-box battle-box-wide dex-hero halo-8"');
    expect(html).toContain('aria-label="Estadísticas base: PS 60, Ataque 50, Defensa 150, At. Esp. 50, Def. Esp. 150, Velocidad 60. Total: 520"');
    expect(html).toMatch(/class="weak-chip type-4">Tierra/);
  });

  test("el valor base de cada fila es una pastilla del color de su nivel y el total va aparte", () => {
    const pills = [...html.matchAll(/class="dex-stat-value ([^"]+)">(\d+)</g)].map((m) => [m[1], m[2]]);
    expect(pills).toEqual([
      ["dex-stat-mid", "60"], ["dex-stat-low", "50"], ["dex-stat-elite", "150"], ["dex-stat-low", "50"], ["dex-stat-elite", "150"], ["dex-stat-mid", "60"],
      ["dex-stat-total", "520"],
    ]);
  });

  test("los EVs se dibujan como barras sobre 252 y el texto queda para los lectores de pantalla", () => {
    expect(html).toContain('class="dex-evs visually-hidden">252 PS / 252 Ataque / 6 Velocidad<');
    const bars = [...html.matchAll(/class="dex-ev-name">([^<]+)<\/span><span class="dex-ev-bar"><span style="width:([\d.]+)%"/g)].map((m) => [m[1], Number(m[2])]);
    expect(bars).toEqual([["PS", 100], ["Ataque", 100], ["Velocidad", (6 / 252) * 100]]);
  });
});
