import { describe, expect, test } from "bun:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { EvolutionStage } from "../types";
import { EvolutionFamily } from "./EvolutionFamily";

const member = (species: number, speciesName: string, form = 0, formName = "") => ({ species, speciesName, form, formName, spriteKey: "unknown" });

const charmander: EvolutionStage[] = [
  { stage: 0, members: [member(4, "Charmander")] },
  { stage: 1, members: [member(5, "Charmeleon")] },
  { stage: 2, members: [member(6, "Charizard")] },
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
  const html = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="Familia evolutiva" />);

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
    const tree = EvolutionFamily({ family: charmander, current: { species: 5, form: 0 }, label: "x", onSelect: (s, f) => selected.push([s, f]) });

    const html = renderToStaticMarkup(<EvolutionFamily family={charmander} current={{ species: 5, form: 0 }} label="x" onSelect={() => {}} />);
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
    const html = renderToStaticMarkup(<EvolutionFamily family={family} current={{ species: 37, form: 1 }} label="x" onSelect={() => {}} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("Alola");
  });
});
