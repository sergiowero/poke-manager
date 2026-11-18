import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Language } from "../i18n";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Meta, PokemonDetail } from "../types";
import { MainTab } from "./PokemonEditor";

const member = (species: number, speciesName: string) => ({ species, speciesName, form: 0, formName: "", spriteKey: "unknown" });

const meta = { heldItems: [], natures: [], statNames: [], maxNicknameLength: 12 } as unknown as Meta;
const pk = {
  summary: { species: 5, form: 0, speciesName: "Charmeleon", nickname: "", level: 20, gender: 0, isShiny: false, isEgg: false, heldItem: 0, heldItemName: "" },
  nature: 0,
  abilityIndex: 0,
  abilityName: "",
  friendship: 70,
  options: { forms: [], abilities: [], genders: [] },
  family: [
    { stage: 0, members: [member(4, "Charmander")] },
    { stage: 1, members: [member(5, "Charmeleon")] },
    { stage: 2, members: [member(6, "Charizard")] },
  ],
} as unknown as PokemonDetail;

const draw = (language: Language) =>
  renderToStaticMarkup(
    <I18nContext.Provider value={makeI18n(language, async () => {})}>
      <MainTab pk={pk} meta={meta} draft={{}} patch={() => {}} applyNow={() => {}} speciesOptions={[]} busy={false} />
    </I18nContext.Provider>,
  );

describe("pestaña Principal: familia evolutiva", () => {
  test("after the field grid there is a section box titled «Familia evolutiva» listing every member", () => {
    const html = draw("es");
    const box = html.indexOf('<section class="battle-box" aria-label="Familia evolutiva"');
    expect(box).toBeGreaterThan(html.lastIndexOf("</label>"));
    const family = html.slice(box);
    for (const name of ["Charmander", "Charmeleon", "Charizard"]) expect(family).toContain(name);
  });

  test("the box title is translated to English", () => {
    expect(draw("en")).toContain('aria-label="Evolution family"');
  });

  test("only the Charmeleon member is current", () => {
    const family = draw("es").slice(draw("es").indexOf('aria-label="Familia evolutiva"'));
    expect(family.match(/aria-current="true"/g)).toHaveLength(1);
    const current = family.slice(family.indexOf('aria-current="true"'));
    expect(current.slice(0, current.indexOf("</div>"))).toContain("Charmeleon");
  });

  test("the family box has no buttons, so it cannot edit the Pokémon", () => {
    const html = draw("es");
    const family = html.slice(html.indexOf('<section class="battle-box"'));
    expect(family).not.toContain("<button");
    expect(family).not.toContain("onclick");
  });
});
