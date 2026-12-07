import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { translate } from "../i18n";
import { DamageMeter } from "./BattleDetail";

const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate("es", key, params);
const draw = (damage: { min: number; max: number } | null, hp = { min: 120, max: 167 }) =>
  renderToStaticMarkup(<DamageMeter damage={damage} hp={hp} species="Aegislash" t={t} />);
const widths = (html: string) => [...html.matchAll(/class="damage-meter-(high|low)" style="width:(\d+)%"/g)].map((m) => [m[1], Number(m[2])]);

describe("barra de daño del ranking de Combate", () => {
  test("lo mínimo contra los PS máximos y lo máximo contra los PS mínimos, en porcentaje", () => {
    const html = draw({ min: 66, max: 126 });
    expect(widths(html)).toEqual([["high", 100], ["low", 40]]);
    expect(html).toContain('title="≈ 40–100 % de los PS de Aegislash"');
    expect(html).toContain('aria-hidden="true"');
  });

  test("si puede debilitarlo de un golpe la barra se marca como KO", () => {
    expect(draw({ min: 66, max: 126 })).toContain('class="damage-meter ko"');
    expect(draw({ min: 6, max: 12 })).toContain('class="damage-meter"');
    expect(widths(draw({ min: 6, max: 12 }))).toEqual([["high", 10], ["low", 4]]);
  });

  test("sin daño o sin PS conocidos no dibuja nada", () => {
    expect(draw(null)).toBe("");
    expect(renderToStaticMarkup(<DamageMeter damage={{ min: 1, max: 2 }} hp={undefined} species="X" t={t} />)).toBe("");
  });
});

describe("filas del ranking: el nombre nunca se queda en una letra por línea", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const rule = (selector: string) => css.split("\n").find((line) => line.startsWith(`${selector} {`)) ?? "";

  test("la fila es una rejilla con una columna de nombre de al menos 11rem y no parte palabras", () => {
    expect(rule(".battle-row")).toContain("display: grid");
    expect(rule(".battle-row")).toContain("minmax(11rem, 1fr)");
    expect(rule(".battle-row")).toContain("overflow-wrap: normal");
  });

  test("cuando la lista es estrecha el movimiento baja a su propia línea", () => {
    expect(rule(".battle-ranking")).toContain("container-type: inline-size");
    const narrow = css.slice(css.indexOf("@container (max-width: 46rem)"));
    expect(narrow).toContain(".battle-row-move, .battle-row-rivals { grid-column: 1 / -1;");
  });
});
