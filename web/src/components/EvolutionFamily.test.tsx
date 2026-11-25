import { describe, expect, test } from "bun:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { translate } from "../i18n";
import type { MessageKey, Params } from "../i18n";
import type { EvolutionCondition, EvolutionMember, EvolutionStage } from "../types";
import { EvolutionFamily } from "./EvolutionFamily";

const tIn = (language: "es" | "en") => (key: MessageKey, params?: Params) => translate(language, key, params);
const t = tIn("es");

const member = (species: number, speciesName: string, form = 0, formName = "", evolutionLevel: number | null = null, conditions: EvolutionCondition[] = []): EvolutionMember =>
  ({ species, speciesName, form, formName, spriteKey: "unknown", evolutionLevel, conditions });
const level = (value: number): EvolutionCondition => ({ kind: "level", level: value, detail: null });

const charmander: EvolutionStage[] = [
  { stage: 0, members: [member(4, "Charmander")] },
  { stage: 1, members: [member(5, "Charmeleon", 0, "", 16)] },
  { stage: 2, members: [member(6, "Charizard", 0, "", 36)] },
];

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

describe("evolution family without onSelect", () => {
  const html = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="Familia evolutiva" t={t} />);

  test("lists every stage and member name", () => {
    expect(html).toContain('aria-label="Familia evolutiva"');
    for (const name of ["Charmander", "Charmeleon", "Charizard"]) expect(html).toContain(name);
    expect(html.match(/battle-family-stage/g)).toHaveLength(3);
  });

  test("only the current member is marked aria-current", () => {
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    const current = html.slice(html.indexOf('aria-current="true"'));
    expect(current.slice(0, current.indexOf("</div>"))).toContain("Charmeleon");
  });

  test("members contain no buttons", () => {
    expect(html).not.toContain("<button");
  });
});

describe("evolution family with onSelect", () => {
  test("members are buttons, the current one is aria-pressed, and a click selects its species and form", () => {
    const selected: [number, number][] = [];
    const tree = EvolutionFamily({ family: charmander, current: { species: 5, form: 0 }, label: "x", t, onSelect: (s, f) => selected.push([s, f]) });

    const html = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" t={t} onSelect={() => {}} />);
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);

    // FamilyMember is a function component: render its element to reach the button's onClick.
    const members = findElements(tree, (e) => typeof e.type === "function" && "member" in (e.props as object));
    expect(members).toHaveLength(3);
    for (const el of members) {
      const rendered = (el.type as (props: unknown) => ReactElement)(el.props);
      const li = rendered as ReactElement<{ children: ReactElement<{ onClick: () => void }> }>;
      li.props.children.props.onClick();
    }
    expect(selected).toEqual([[4, 0], [5, 0], [6, 0]]);
  });

  test("a regional form is only current for its own form", () => {
    const family: EvolutionStage[] = [{ stage: 0, members: [member(37, "Vulpix", 0, "Normal"), member(37, "Vulpix", 1, "Alola")] }];
    const html = renderToStaticMarkup(<EvolutionFamily family={family} current={{ species: 37, form: 1 }} label="x" t={t} onSelect={() => {}} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("Alola");
  });
});

describe("evolution family with onSelect and canSelect", () => {
  const html = renderToStaticMarkup(
    <EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" t={t} onSelect={() => {}} canSelect={(species) => species !== 6} />,
  );

  test("AC-2: selectable members are buttons titled with their name, the current one aria-pressed=true and the others false", () => {
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('title="Charmander"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
  });

  test("AC-3: a member canSelect rejects stays a static div without a button, even with onSelect", () => {
    expect(html).toContain('<div class="battle-family-member" title="Charizard">');
    expect(html.slice(html.indexOf("Charizard"))).not.toContain("<button");
  });

  test("AC-3: only the selectable members call onSelect", () => {
    const selected: [number, number][] = [];
    const tree = EvolutionFamily({ family: charmander, current: { species: 5, form: 0 }, label: "x", t, onSelect: (s, f) => selected.push([s, f]), canSelect: (s) => s !== 6 });
    const members = findElements(tree, (e) => typeof e.type === "function" && "member" in (e.props as object));
    const handlers = members.map((el) => (el.props as { onSelect?: () => void }).onSelect);
    expect(handlers.map((h) => h !== undefined)).toEqual([true, true, false]);
    handlers.forEach((h) => h?.());
    expect(selected).toEqual([[4, 0], [5, 0]]);
  });

  test("AC-7: without onSelect, canSelect is ignored and every member stays static", () => {
    const plain = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" t={t} canSelect={() => true} />);
    expect(plain).not.toContain("<button");
    expect(plain.match(/aria-current="true"/g)).toHaveLength(1);
  });
});

describe("evolution level label", () => {
  const levelSpans = (html: string) => [...html.matchAll(/<span class="muted small evolution-level">([^<]*)<\/span>/g)].map((m) => m[1]);

  test("a member that evolves by level shows it localized, static or clickable", () => {
    for (const onSelect of [undefined, () => {}]) {
      const es = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" t={tIn("es")} onSelect={onSelect} />);
      expect(levelSpans(es)).toEqual(["Nv. 16", "Nv. 36"]);
      const en = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" t={tIn("en")} onSelect={onSelect} />);
      expect(levelSpans(en)).toEqual(["Lv. 16", "Lv. 36"]);
    }
  });

  test("a member without evolution level shows no label, not even 0", () => {
    const family: EvolutionStage[] = [{ stage: 0, members: [member(133, "Eevee")] }, { stage: 1, members: [member(134, "Vaporeon")] }];
    const html = renderToStaticMarkup(<EvolutionFamily family={family} current={{ species: 133, form: 0 }} label="x" t={t} />);
    expect(html).not.toContain("evolution-level");
    expect(html).not.toMatch(/Nv\./);
    expect(html).not.toContain(">0<");
  });
});

describe("evolution conditions (showConditions)", () => {
  const conditionTexts = (html: string) => [...html.matchAll(/<li class="evolution-condition">([^<]*)<\/li>/g)].map((m) => m[1]);
  const linear: EvolutionStage[] = [
    { stage: 0, members: [member(4, "Charmander")] },
    { stage: 1, members: [member(5, "Charmeleon", 0, "", 16, [level(16)])] },
    { stage: 2, members: [member(6, "Charizard", 0, "", 36, [level(36)])] },
  ];
  const eevee: EvolutionStage[] = [
    { stage: 0, members: [member(133, "Eevee")] },
    {
      stage: 1,
      members: [
        member(134, "Vaporeon", 0, "", null, [{ kind: "useItem", level: null, detail: "Water Stone" }]),
        member(196, "Espeon", 0, "", null, [{ kind: "friendshipDay", level: null, detail: null }]),
      ],
    },
  ];
  const milotic: EvolutionStage[] = [
    { stage: 0, members: [member(349, "Feebas")] },
    { stage: 1, members: [member(350, "Milotic", 0, "", null, [{ kind: "beauty", level: null, detail: null }, { kind: "tradeHeldItem", level: null, detail: "Prism Scale" }])] },
  ];
  const render = (family: EvolutionStage[], language: "es" | "en", showConditions = true) =>
    renderToStaticMarkup(<EvolutionFamily family={family} current={{ species: 5, form: 0 }} label="x" t={tIn(language)} showConditions={showConditions} />);

  test("AC-8: Charmeleon shows «Nv. 16», Charizard «Nv. 36» and Charmander no condition", () => {
    const html = render(linear, "es");
    expect(conditionTexts(html)).toEqual(["Nv. 16", "Nv. 36"]);
    expect(html.match(/evolution-conditions/g)).toHaveLength(2);
  });

  test("AC-7: each evolution of Eevee shows its sentence in the active language", () => {
    expect(conditionTexts(render(eevee, "es"))).toEqual(["Usar Water Stone", "Amistad alta de día"]);
    expect(conditionTexts(render(eevee, "en"))).toEqual(["Use Water Stone", "High friendship during the day"]);
  });

  test("AC-7: the member being looked at is highlighted", () => {
    const html = render(linear, "es");
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });

  test("AC-6: a member reachable in more than one way lists every way", () => {
    expect(conditionTexts(render(milotic, "en"))).toEqual(["High beauty", "Trade holding Prism Scale"]);
  });

  test("the level is shown once, as a condition, instead of the separate level label", () => {
    expect(render(linear, "es")).not.toContain("evolution-level");
  });

  test("AC-9: a kind without a specific text shows the generic one", () => {
    const family: EvolutionStage[] = [{ stage: 0, members: [member(1, "A")] }, { stage: 1, members: [member(2, "B", 0, "", null, [{ kind: "somethingNew", level: null, detail: null }])] }];
    expect(conditionTexts(render(family, "es"))).toEqual(["Condición especial"]);
    expect(conditionTexts(render(family, "en"))).toEqual(["Special condition"]);
  });

  test("AC-10: without showConditions (Combate and the editor) no conditions text is shown and the level label stays", () => {
    const html = render(linear, "es", false);
    expect(html).not.toContain("evolution-condition");
    expect(html).toContain("evolution-level");
    expect(html).toContain("Nv. 16");
  });
});
