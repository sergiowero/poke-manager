import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { catalogs, translate } from "../i18n";
import type { MessageKey, Params } from "../i18n";
import type { Matchup, MatchupEntry } from "../types";
import { BattleControls, BattleDetail, DoubleBattleDetail } from "./BattleDetail";
import { EvolutionFamily } from "./EvolutionFamily";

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
  test("header, defenses, stats, family and ranking each live in their own labelled box", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={matchup} statNames={statNames} level={50} onLevelChange={() => {}} gameId="g1" onSelect={() => {}} t={t} />,
    );
    const boxes = [...html.matchAll(/<section class="battle-box[^"]*"[^>]*aria-label="([^"]+)"/g)].map((match) => match[1]);
    expect(boxes).toEqual(["Datos del Pokémon", "Debilidades y fortalezas", "Estadísticas", "Familia evolutiva", "Mejor opción de tu equipo"]);
  });

  test("the form select sits inside the header box, after the level control", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={matchup} statNames={statNames} level={50} onLevelChange={() => {}} gameId="g1" onSelect={() => {}} t={t} />,
    );
    const header = html.slice(html.indexOf('aria-label="Datos del Pokémon"'), html.indexOf('aria-label="Debilidades y fortalezas"'));
    expect(header.indexOf("<select")).toBeGreaterThan(header.indexOf("Nivel"));
  });
});

describe("battle detail family", () => {
  const withFamily = {
    ...matchup,
    target: {
      ...matchup.target,
      family: [
        { stage: 0, members: [{ species: 37, form: 1, speciesName: "Vulpix", formName: "Alola", spriteKey: "unknown" }] },
        { stage: 1, members: [{ species: 38, form: 1, speciesName: "Ninetales", formName: "Alola", spriteKey: "unknown" }] },
      ],
    },
  } as Matchup;

  test("family members are buttons and only the one being looked at is aria-pressed", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={withFamily} statNames={statNames} level={50} onLevelChange={() => {}} gameId="g1" onSelect={() => {}} t={t} />,
    );
    const family = html.slice(html.indexOf('<ol class="battle-family"'), html.indexOf("</ol>", html.indexOf('<ol class="battle-family"')));
    const buttons = [...family.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('aria-pressed="true"');
    expect(buttons[1]).toContain('aria-pressed="false"');
  });

  test("clicking a family member reports its species and form to onSelect", () => {
    const selected: [number, number][] = [];
    const tree = BattleDetail({ data: withFamily, statNames, level: 50, onLevelChange: () => {}, onSelect: (species, form) => selected.push([species, form]), gameId: "g1", t });
    const family = findElements(tree, (element) => element.type === EvolutionFamily)[0] as ReactElement<{ onSelect?: (species: number, form: number) => void }>;
    expect(family.props.onSelect).toBeDefined();
    family.props.onSelect!(38, 1);
    expect(selected).toEqual([[38, 1]]);
  });
});

const member = (slot: number, tier: MatchupEntry["tier"], score: number, defenseFactor: number, effectiveness: number | null): MatchupEntry =>
  ({
    slot,
    species: 25,
    speciesName: `Mon${slot}`,
    form: 0,
    nickname: "",
    spriteKey: "unknown",
    level: 50,
    stats: [100, 100, 100, 100, 100, 100],
    types: [],
    bestMove: effectiveness === null ? null : { move: 1, name: "Move", type: 1, typeName: "Normal", category: 2, power: 50, accuracy: 90, stab: false, effectiveness, score: 1 },
    offenseScore: 1,
    defenseFactor,
    score,
    tier,
  }) as MatchupEntry;

const render = (ranking: MatchupEntry[]) =>
  renderToStaticMarkup(
    <BattleDetail data={{ ...matchup, ranking }} statNames={statNames} level={50} onLevelChange={() => {}} gameId="g1" onSelect={() => {}} t={t} />,
  );

const rows = (html: string) => html.slice(html.indexOf('class="battle-ranking"')).split('<li class="battle-row').slice(1);

describe("battle detail ranking", () => {
  test("the ranking box carries the full-width class", () => {
    expect(render([])).toMatch(/<section class="battle-box battle-box-wide"[^>]*aria-label="Mejor opción de tu equipo"/);
  });

  test("rows are shown by tier then score, whatever order the data arrives in", () => {
    const html = render([member(0, "unfavorable", 300, 1, null), member(1, "favorable", 90, 1, null), member(2, "neutral", 150, 1, null), member(3, "favorable", 180, 1, null)]);
    expect(rows(html).map((row) => /Mon\d/.exec(row)?.[0])).toEqual(["Mon3", "Mon1", "Mon2", "Mon0"]);
  });

  test("a member whose best move is ×2 or ×4 shows the green pill", () => {
    const html = render([member(0, "favorable", 1, 1, 4)]);
    expect(html).toContain('class="advantage-pill"');
    expect(html).toContain(">Pega ×4<");
  });

  test("el mejor movimiento muestra nombre, tipo, categoría, potencia y precisión", () => {
    const [row] = rows(render([member(0, "favorable", 1, 1, 2)]));
    const move = row.slice(row.indexOf('class="battle-row-move"'));
    expect(move).toContain("Move");
    expect(move).toContain("Normal");
    expect(move).toContain(">Especial<");
    expect(move).toContain(">50<");
    expect(move).toContain(">90%<");
  });

  test("en inglés la categoría del mejor movimiento sale en inglés", () => {
    const html = renderToStaticMarkup(
      <BattleDetail data={{ ...matchup, ranking: [member(0, "favorable", 1, 1, 2)] }} statNames={statNames} level={50} onLevelChange={() => {}} onSelect={() => {}} t={(key, params) => translate("en", key, params)} />,
    );
    expect(html).toContain(">Special<");
    expect(html).not.toContain(">Especial<");
  });

  test("no advantage pill at ×1 or without a damaging move", () => {
    expect(render([member(0, "neutral", 1, 1, 1), member(1, "neutral", 1, 1, null)])).not.toContain("advantage-pill");
  });

  test("a member that takes ×2 and hits ×4 shows both pills with different classes", () => {
    const html = render([member(0, "neutral", 1, 2, 4)]);
    expect(html).toContain('class="danger-pill"');
    expect(html).toContain('class="advantage-pill"');
    expect(html).toContain(">Recibe ×2<");
    expect(html).toContain(">Pega ×4<");
  });
});

const physicalMember = (stab: boolean, effectiveness: number, entryLevel = 50): MatchupEntry => {
  const base = member(0, "favorable", 1, 1, effectiveness);
  return { ...base, level: entryLevel, bestMove: { ...base.bestMove!, category: 1, power: 80, stab } } as MatchupEntry;
};

const renderAgainst = (ranking: MatchupEntry[], statRanges: { min: number; max: number }[], language: "es" | "en" = "es") =>
  renderToStaticMarkup(
    <BattleDetail data={{ target: { ...matchup.target, statRanges }, ranking } as Matchup} statNames={statNames} level={50} onLevelChange={() => {}} onSelect={() => {}} t={(key, params) => translate(language, key, params)} />,
  );

const rangesWith = (defense: { min: number; max: number }, others = { min: 1, max: 1 }) =>
  Array.from({ length: 6 }, (_, i) => (i === 2 ? defense : others));

describe("battle detail ranking: daño estimado", () => {
  test("un mejor movimiento físico con STAB y ×2 muestra el rango con la Defensa máxima para el mínimo y la mínima para el máximo", () => {
    const [row] = rows(renderAgainst([physicalMember(true, 2)], rangesWith({ min: 50, max: 200 })));
    expect(row).toContain(">48–216 PS<");
  });

  test("sin STAB no se aplica la bonificación", () => {
    const [row] = rows(renderAgainst([physicalMember(false, 2)], rangesWith({ min: 50, max: 200 })));
    expect(row).toContain(">32–144 PS<");
  });

  test("con una Defensa de 100 en ambos extremos, STAB y ×2 dan 92–110", () => {
    const [row] = rows(renderAgainst([physicalMember(true, 2)], rangesWith({ min: 100, max: 100 })));
    expect(row).toContain(">92–110 PS<");
  });

  test("al cambiar los rangos de stats de la especie (otro nivel) el rango de daño se recalcula", () => {
    const wide = rows(renderAgainst([physicalMember(true, 2)], rangesWith({ min: 50, max: 200 })))[0];
    const narrow = rows(renderAgainst([physicalMember(true, 2)], rangesWith({ min: 100, max: 100 })))[0];
    expect(wide).not.toEqual(narrow);
  });

  test("un mejor movimiento especial usa la Defensa Esp. de la especie", () => {
    const special = member(0, "favorable", 1, 1, 1);
    const ranges = Array.from({ length: 6 }, (_, i) => (i === 4 ? { min: 100, max: 100 } : { min: 1, max: 1 }));
    const [row] = rows(renderAgainst([special], ranges));
    expect(row).toContain(">20–24 PS<");
  });

  test("un miembro sin movimientos de daño sigue mostrando el aviso y no muestra rango", () => {
    const [row] = rows(renderAgainst([member(0, "unfavorable", 1, 1, null)], rangesWith({ min: 100, max: 100 })));
    expect(row).toContain("Sin movimientos de daño");
    expect(row).not.toContain("move-damage");
    expect(row).not.toContain(" PS<");
  });

  test("con efectividad ×0 el rango es 0–0", () => {
    const [row] = rows(renderAgainst([physicalMember(false, 0)], rangesWith({ min: 100, max: 100 })));
    expect(row).toContain(">0–0 PS<");
  });

  test("en inglés la unidad y el tooltip salen traducidos", () => {
    const [row] = rows(renderAgainst([physicalMember(true, 2)], rangesWith({ min: 100, max: 100 }), "en"));
    expect(row).toContain(">92–110 HP<");
    expect(row).toContain("Estimated damage");
    expect(row).not.toContain(">92–110 PS<");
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

  test("sections are a two-equal-column grid and the ranking box spans every column", () => {
    const sections = rule(".battle-sections");
    expect(sections).toContain("display: grid");
    expect(sections).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
    expect(sections).toContain("gap: 1rem");
    expect(rule(".battle-box-wide")).toContain("grid-column: 1 / -1");
  });

  test("half-width boxes keep their content inside: no fixed minimums wider than a half box", () => {
    const minimum = /minmax\((?:min\(100%, )?(\d+)px/.exec(rule(".battle-defenses"));
    expect(Number(minimum?.[1])).toBeLessThanOrEqual(160);
    expect(rule(".battle-box")).toContain("min-width: 0");
  });

  test("stats table never breaks words mid-cell: cells keep their words and the wrapper scrolls", () => {
    const cells = rule(".battle-stats th, .battle-stats td");
    expect(cells).toContain("overflow-wrap: normal");
    expect(cells).toContain("white-space: nowrap");
    expect(rule(".battle-stats-scroll")).toContain("overflow-x: auto");
    expect(render([])).toContain('<div class="battle-stats-scroll"><table class="battle-stats">');
  });

  test("on narrow screens the sections stack in a single column", () => {
    const media = css.split("\n").find((line) => line.startsWith("@media (max-width: 800px)") && line.includes(".battle-sections")) ?? "";
    expect(media).toMatch(/\.battle-sections \{ grid-template-columns: 1fr;/);
  });

  test("the advantage pill uses the ok tokens and a pill radius, apart from the red danger pill", () => {
    const advantage = rule(".advantage-pill");
    expect(advantage).toContain("var(--ok-bg)");
    expect(advantage).toContain("var(--ok-text)");
    expect(advantage).toContain("border-radius: 999px");
    expect(advantage).not.toContain("--error-bg");
    expect(rule(".danger-pill")).toContain("var(--error-bg)");
  });

  test("the controls container is a column", () => {
    expect(rule(".battle-controls")).toContain("flex-direction: column");
  });

  const hoverSelector = ".battle-target > a:hover .sprite, .battle-target > a:focus-visible .sprite";

  test("AC-1: the target sprite keeps its resting look and animates transform and box-shadow", () => {
    const resting = rule(".battle-target > a .sprite");
    expect(resting).toContain("background: var(--panel)");
    expect(resting).toContain("border-radius: 50%");
    expect(resting).toContain("box-shadow: var(--shadow)");
    expect(resting).toContain("padding: .2rem");
    expect(resting).toMatch(/transition:[^;]*transform \.2s/);
    expect(resting).toMatch(/transition:[^;]*box-shadow/);
  });

  test("AC-2: hovering the target sprite link scales the sprite like a box slot", () => {
    expect(rule(".slot:hover .sprite")).toContain("transform: scale(1.08)");
    expect(rule(hoverSelector)).toContain("transform: scale(1.08)");
  });

  test("AC-3: the hover ring uses the accent color of the box slot hover border and keeps the shadow", () => {
    expect(rule(".slot:hover:not(:disabled)")).toContain("color-mix(in srgb, var(--accent) 35%, transparent)");
    const hover = rule(hoverSelector);
    expect(hover).toContain("color-mix(in srgb, var(--accent) 35%, transparent)");
    expect(hover).toContain("var(--shadow)");
  });

  test("AC-4: keyboard focus on the sprite link gets the same effect as hover", () => {
    expect(rule(hoverSelector)).toContain(".battle-target > a:focus-visible .sprite");
  });

  test("AC-5: the box slot hover effect is unchanged", () => {
    expect(rule(".slot .sprite")).toContain("transition: transform .2s");
    expect(rule(".slot:hover .sprite")).toContain("transform: scale(1.08)");
  });

  test("AC-6: the target sprite is rendered inside a.battle-target-link within .battle-target", () => {
    const html = renderToStaticMarkup(
      BattleDetail({ data: matchup, statNames, level: 50, onLevelChange: () => {}, onSelect: () => {}, gameId: "g1", t }),
    );
    expect(html).toMatch(/<div class="battle-target"><a class="battle-target-link"[^>]*><[^>]*sprite/);
  });
});


describe("enlace a la entrada de la Pokédex", () => {
  const pikachu = {
    ...matchup,
    target: { ...matchup.target, species: 25, speciesName: "Pikachu", form: 0, formName: null, forms: [{ form: 0, name: "Normal" }] },
  } as unknown as Matchup;
  const draw = (data: Matchup) => BattleDetail({ data, statNames, level: 50, onLevelChange: () => {}, onSelect: () => {}, gameId: "g1", t });
  const links = (tree: unknown) => findElements(tree, (element) => element.type === "a") as ReactElement<Record<string, unknown>>[];
  const dataBox = (html: string) => html.slice(html.indexOf('aria-label="Datos del Pokémon"'), html.indexOf('aria-label="Debilidades y fortalezas"'));

  test("AC-1: el sprite y el nombre del elegido son enlaces a /pokedex/25?game=g1 en una pestaña nueva", () => {
    const anchors = links(draw(pikachu));
    expect(anchors).toHaveLength(2);
    for (const anchor of anchors) {
      expect(anchor.props.href).toBe("/pokedex/25?game=g1");
      expect(anchor.props.target).toBe("_blank");
      expect(anchor.props.rel).toContain("noopener");
    }
    const [sprite, name] = anchors.map((anchor) => renderToStaticMarkup(anchor));
    expect(sprite).toContain("sprite");
    expect(name).toContain("Pikachu");
  });

  test("AC-2: con una forma alternativa el enlace apunta a la especie sin forma y la forma sigue junto al nombre", () => {
    const raichu = {
      ...matchup,
      target: { ...matchup.target, species: 26, speciesName: "Raichu", form: 1, formName: "Alola" },
    } as unknown as Matchup;
    const tree = draw(raichu);
    expect(links(tree)).toHaveLength(2);
    for (const anchor of links(tree)) expect(anchor.props.href).toBe("/pokedex/26?game=g1");
    const header = dataBox(renderToStaticMarkup(tree));
    expect(header).toContain("Raichu");
    expect(header).toContain("Alola");
    const name = renderToStaticMarkup(links(tree)[1]);
    expect(name).not.toContain("Alola");
  });

  test("AC-4: el ranking y la familia no llevan enlaces a la Pokédex; los miembros de la familia siguen siendo botones", () => {
    const withTeam = {
      ...pikachu,
      target: {
        ...pikachu.target,
        family: [{ stage: 0, members: [{ species: 25, form: 0, speciesName: "Pikachu", formName: null, spriteKey: "unknown" }] }],
      },
      ranking: [{
        slot: 1, nickname: null, speciesName: "Charmander", spriteKey: "unknown", level: 12, tier: "neutral",
        stats: [1, 1, 1, 1, 1, 1], types: [], bestMove: null, defenseFactor: 1,
      }],
    } as unknown as Matchup;
    const html = renderToStaticMarkup(draw(withTeam) as ReactElement);
    expect(html).toContain("battle-row");
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(dataBox(html).match(/<a /g)).toHaveLength(2);
    expect(html).toContain('<button');
  });

  test("AC-5: el enlace tiene nombre accesible y título traducidos en todos los idiomas", () => {
    for (const language of Object.keys(catalogs) as (keyof typeof catalogs)[]) {
      expect(catalogs[language]["battle.openPokedex"]).toBeTruthy();
      const label = translate(language, "battle.openPokedex", { name: "Pikachu" });
      expect(label).toContain("Pikachu");
      const tr = (key: MessageKey, params?: Params) => translate(language, key, params);
      const tree = BattleDetail({ data: pikachu, statNames, level: 50, onLevelChange: () => {}, onSelect: () => {}, gameId: "g1", t: tr });
      expect(links(tree)).toHaveLength(2);
      for (const anchor of links(tree)) {
        expect(anchor.props["aria-label"]).toBe(label);
        expect(anchor.props.title).toBe(label);
      }
    }
  });
});

describe("double battle detail", () => {
  const other = {
    ...matchup,
    target: { ...matchup.target, species: 59, speciesName: "Arcanine", form: 0, formName: "", forms: [{ form: 0, name: "Normal" }] },
  } as Matchup;
  const mon = (slot: number, name: string, tier: MatchupEntry["tier"], score: number, moveName: string, effectiveness: number, defenseFactor: number) =>
    ({
      slot, species: 25, speciesName: name, form: 0, formName: "", nickname: "", spriteKey: "unknown", level: 50,
      stats: [100, 100, 100, 100, 100, 100], types: [], offenseScore: 1, defenseFactor, score, tier,
      bestMove: { move: 1, name: moveName, type: 1, typeName: "Normal", category: 2, power: 50, accuracy: 90, stab: false, effectiveness, score: 1 },
    }) as MatchupEntry;
  const noop = () => {};
  const draw = (first: Matchup, second: Matchup) =>
    renderToStaticMarkup(
      <DoubleBattleDetail
        rivals={[
          { data: first, level: 50, onLevelChange: noop, onSelect: noop },
          { data: second, level: 50, onLevelChange: noop, onSelect: noop },
        ]}
        statNames={statNames} gameId="g1" t={t}
      />,
    );

  test("each rival gets a labelled column with the four sections and the full-width ranking comes after both", () => {
    const html = draw(matchup, other);
    expect(html).toContain('aria-label="Rival 1: Vulpix"');
    expect(html).toContain('aria-label="Rival 2: Arcanine"');
    const columns = html.split('<div class="battle-rival"').slice(1);
    expect(columns).toHaveLength(2);
    for (const column of columns) {
      for (const label of ["Datos del Pokémon", "Debilidades y fortalezas", "Estadísticas", "Familia evolutiva"]) expect(column).toContain(`aria-label="${label}"`);
    }
    expect(columns[0]).toContain("Vulpix");
    expect(columns[0]).not.toContain("Arcanine");
    expect(html.indexOf('battle-box battle-box-wide')).toBeGreaterThan(html.lastIndexOf("Familia evolutiva"));
    expect(html.match(/battle-box-wide/g)).toHaveLength(1);
  });

  test("rows follow the combined ranking and show the best move, pills and damage per rival, labelled with its name", () => {
    const first = { ...matchup, ranking: [mon(0, "Mon0", "neutral", 10, "Surf0", 1, 1), mon(1, "Mon1", "favorable", 5, "Rayo1", 2, 2)] } as Matchup;
    const second = { ...other, ranking: [mon(0, "Mon0", "neutral", 10, "Surf0b", 1, 1), mon(1, "Mon1", "neutral", 5, "Rayo1b", 1, 1)] } as Matchup;
    const html = draw(first, second);
    const list = html.slice(html.indexOf('class="battle-ranking"'));
    const rows = list.split('<li class="battle-row').slice(1);
    expect(rows.map((row) => /Mon\d/.exec(row)?.[0])).toEqual(["Mon1", "Mon0"]);
    expect(rows[0]).toContain("tier-favorable");
    expect(rows[0]).toContain("Rayo1");
    expect(rows[0]).toContain("Rayo1b");
    expect(rows[0]).toContain('aria-label="Rival 1: Vulpix"');
    expect(rows[0]).toContain('aria-label="Rival 2: Arcanine"');
    expect(rows[0]).toContain("danger-pill");
    expect(rows[0]).toContain("advantage-pill");
    expect(rows[1]).not.toContain("danger-pill");
    expect(rows[1]).toContain("tier-neutral");
  });

  test("AC-12: with an empty party the ranking says there are no Pokémon", () => {
    const html = draw(matchup, other);
    expect(html).toContain("No tienes Pokémon en el equipo");
    expect(html).not.toContain("battle-ranking");
  });
});

describe("AC-13: texts of the rival slots and double battle", () => {
  const keys = ["battle.rivals", "battle.rival1", "battle.rival2", "battle.rivalEmpty", "battle.rival2Add", "battle.rival2Clear", "battle.rivalHint", "battle.rivalNamed"];
  test("every new key exists and is non-empty in English and Spanish", () => {
    for (const language of Object.keys(catalogs) as (keyof typeof catalogs)[]) {
      for (const key of keys) expect(catalogs[language][key], `${language}:${key}`).toBeTruthy();
    }
    expect(translate("en", "battle.rivalNamed", { rival: "Rival 2", name: "Arcanine" })).toBe("Rival 2: Arcanine");
    expect(translate("es", "battle.rival2Clear")).not.toBe(translate("en", "battle.rival2Clear"));
  });
});
