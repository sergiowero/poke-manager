import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { translate } from "../i18n";
import type { MessageKey, Params } from "../i18n";
import type { Matchup } from "../types";
import { BattleControls, BattleDetail } from "./BattleDetail";

const t = (key: MessageKey, params?: Params) => translate("es", key, params);

const alolaForms = [
  { form: 0, name: "Normal" },
  { form: 1, name: "Alola" },
];

/** Depth-first search of an element tree (not rendered DOM) so event handlers can be invoked. */
function findElements(node: unknown, predicate: (element: ReactElement) => boolean, found: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    node.forEach((child) => findElements(child, predicate, found));
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<{ children?: unknown }>;
    if (predicate(element)) found.push(element);
    findElements(element.props.children, predicate, found);
  }
  return found;
}

function controls(forms: { form: number; name: string }[], handlers: { onLevel?: (level: number) => void; onForm?: (form: number) => void } = {}) {
  return BattleControls({
    level: 37,
    forms,
    form: 0,
    onLevelChange: handlers.onLevel ?? (() => {}),
    onFormChange: handlers.onForm ?? (() => {}),
    t,
  });
}

const matchup: Matchup = {
  target: {
    species: 37,
    speciesName: "Vulpix",
    form: 1,
    formName: "Alola",
    spriteKey: "unknown",
    level: 50,
    types: [{ id: 14, name: "Hielo" }],
    baseStats: [38, 41, 40, 50, 65, 65],
    statRanges: Array.from({ length: 6 }, () => ({ min: 10, max: 20 })),
    forms: alolaForms,
    family: [{ stage: 0, members: [{ species: 37, form: 1, speciesName: "Vulpix", formName: "Alola", spriteKey: "unknown" }] }],
    defenses: [{ type: 9, name: "Fuego", multiplier: 2 }],
  },
  ranking: [],
} as unknown as Matchup;

const statNames = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"];

describe("battle controls", () => {
  test("a species with several forms stacks Nivel first and Forma after it in a column container", () => {
    const html = renderToStaticMarkup(controls(alolaForms));
    expect(html).toContain('class="battle-controls"');
    expect(html.indexOf("Nivel")).toBeGreaterThan(-1);
    expect(html.indexOf("Forma")).toBeGreaterThan(html.indexOf("Nivel"));
    const rows = findElements(controls(alolaForms), (element) => element.type === "label");
    expect(rows).toHaveLength(2);
    expect(renderToStaticMarkup(rows[0])).toContain("Nivel");
    expect(renderToStaticMarkup(rows[1])).toContain("Forma");
  });

  test("a species with a single form shows only the Nivel control", () => {
    const html = renderToStaticMarkup(controls([{ form: 0, name: "Normal" }]));
    expect(html).toContain("Nivel");
    expect(html).not.toContain("Forma");
    expect(html).not.toContain("<select");
  });

  test("picking another form reports the form number and leaves the level untouched", () => {
    const forms: number[] = [];
    const levels: number[] = [];
    const tree = controls(alolaForms, { onForm: (form) => forms.push(form), onLevel: (level) => levels.push(level) });
    const select = findElements(tree, (element) => element.type === "select")[0] as ReactElement<{ onChange: (event: unknown) => void }>;
    select.props.onChange({ target: { value: "1" } });
    expect(forms).toEqual([1]);
    expect(levels).toEqual([]);
  });
});

describe("battle detail sections", () => {
  test("header, defenses, family, stats and ranking each live in their own labelled box", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={matchup} statNames={statNames} level={50} onLevelChange={() => {}} onSelect={() => {}} t={t} />,
    );
    const boxes = [...html.matchAll(/<section class="battle-box"[^>]*aria-label="([^"]+)"/g)].map((match) => match[1]);
    expect(boxes).toEqual(["Datos del Pokémon", "Debilidades y fortalezas", "Familia evolutiva", "Estadísticas", "Mejor opción de tu equipo"]);
  });

  test("the form select sits inside the header box, after the level control", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={matchup} statNames={statNames} level={50} onLevelChange={() => {}} onSelect={() => {}} t={t} />,
    );
    const header = html.slice(html.indexOf('aria-label="Datos del Pokémon"'), html.indexOf('aria-label="Debilidades y fortalezas"'));
    expect(header.indexOf("<select")).toBeGreaterThan(header.indexOf("Nivel"));
  });
});

describe("battle detail styles", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const rule = (selector: string) => css.split("\n").find((line) => line.startsWith(`${selector} {`)) ?? "";

  test("section boxes have border, radius and padding from theme tokens, with a gap between them", () => {
    const box = rule(".battle-box");
    expect(box).toContain("border: 1px solid var(--border)");
    expect(box).toContain("border-radius: var(--radius)");
    expect(box).toContain("padding:");
    expect(box).toContain("background: var(--panel-2)");
    expect(rule(".battle-sections")).toContain("gap: 1rem");
  });

  test("the controls container is a column", () => {
    expect(rule(".battle-controls")).toContain("flex-direction: column");
  });
});
