import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { click, fakeContainer, installFakeDom, pressKey, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import { Picker, type PickerOption } from "./common";

let restore = () => {};
beforeAll(() => { restore = installFakeDom(); });
afterAll(() => restore());

const options: PickerOption[] = [
  { id: 1, name: "Bulbasaur", detail: "#1", icon: <i className="icon-1" />, helpUrl: "https://help/1" },
  { id: 2, name: "Ivysaur", detail: "#2", helpUrl: null },
  { id: 3, name: "Venusaur", detail: "#3", helpUrl: null },
];

const mount = (props: Partial<Parameters<typeof Picker>[0]> = {}) => {
  const picked: number[] = [];
  const container = fakeContainer();
  const root = createRoot(container as never);
  act(() => {
    root.render(
      <I18nContext.Provider value={makeI18n("es", async () => {})}>
        <Picker options={options} value={2} ariaLabel="Especie" onChange={(id) => picked.push(id)} {...props} />
      </I18nContext.Provider>,
    );
  });
  const button = () => container.querySelector("button") as FakeNode;
  return {
    container, picked, button,
    open: () => act(() => click(container, button())),
    search: () => container.querySelector("input") as FakeNode,
    optionsList: () => container.querySelectorAll("li").filter((li) => li.getAttribute("role") === "option"),
  };
};

describe("Picker por defecto", () => {
  test("el valor elegido muestra su nombre y cada opción su icono, nombre, detalle y enlace de ayuda", () => {
    const view = mount();
    expect(view.button().text).toContain("Ivysaur");
    view.open();
    const [first, second] = view.optionsList();
    expect(first.text).toContain("Bulbasaur");
    expect(first.text).toContain("#1");
    expect(first.querySelector("i.icon-1")).not.toBeNull();
    expect(first.querySelector("a")?.getAttribute("href")).toBe("https://help/1");
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(first.getAttribute("aria-selected")).toBe("false");
  });

  test("elegir con clic emite el id y cierra el desplegable", () => {
    const view = mount();
    view.open();
    act(() => click(view.container, view.optionsList()[2]));
    expect(view.picked).toEqual([3]);
    expect(view.optionsList()).toHaveLength(0);
  });
});

describe("Picker con dibujo propio de opciones y valor", () => {
  const custom = {
    renderOption: (option: PickerOption) => <span className="custom-option">{`opción ${option.name}`}</span>,
    renderValue: (option: PickerOption) => <span className="custom-value">{`valor ${option.name}`}</span>,
    className: "tall-picker",
  };

  test("el valor y las opciones se dibujan con los renders dados, y el enlace de ayuda se conserva", () => {
    const view = mount(custom);
    expect(view.button().text).toContain("valor Ivysaur");
    expect(view.button().text).not.toContain("Ivysaur#2");
    view.open();
    const [first] = view.optionsList();
    expect(first.text).toContain("opción Bulbasaur");
    expect(first.text).not.toContain("#1");
    expect(first.querySelector("a")?.getAttribute("href")).toBe("https://help/1");
    expect(view.container.querySelector("div.tall-picker")).not.toBeNull();
  });

  test("el render de opción sabe cuál está elegida", () => {
    const view = mount({ renderOption: (option: PickerOption, selected: boolean) => <span>{`${option.name}${selected ? " ✓" : ""}`}</span> });
    view.open();
    expect(view.optionsList().map((o) => o.text.includes("✓"))).toEqual([false, true, false]);
  });

  test("la búsqueda, las flechas y Enter eligen igual que antes", () => {
    const view = mount(custom);
    view.open();
    act(() => typeInto(view.search(), "saur"));
    expect(view.optionsList()).toHaveLength(3);
    act(() => typeInto(view.search(), "ivy"));
    expect(view.optionsList().map((o) => o.text)).toEqual(["opción Ivysaur"]);
    act(() => typeInto(view.search(), "saur"));
    act(() => pressKey(view.search(), "ArrowDown"))
    act(() => pressKey(view.search(), "Enter"));
    expect(view.picked).toEqual([2]);
    expect(view.optionsList()).toHaveLength(0);
  });

  test("sin valor elegido sigue mostrando el marcador de posición", () => {
    const view = mount({ ...custom, value: null, placeholder: "Elige" });
    expect(view.button().text).toContain("Elige");
    expect(view.button().text).not.toContain("valor");
  });
});

describe("Picker con filtro de tipos", () => {
  const GRASS = { id: 11, name: "Planta" }, FIRE = { id: 9, name: "Fuego" };
  const species: PickerOption[] = [
    { id: 1, name: "Bulbasaur", types: [11, 3] },
    { id: 2, name: "Butterfree", types: [6, 2] },
    { id: 4, name: "Charmander", types: [9] },
    { id: 114, name: "Tangela", types: [11] },
  ];

  const openWithFilter = () => {
    const view = mount({ options: species, value: null, typeFilter: [GRASS, FIRE] });
    view.open();
    return view;
  };
  const addType = (view: ReturnType<typeof mount>, id: number) => {
    act(() => typeInto(view.container.querySelector("select") as FakeNode, String(id)));
    act(() => click(view.container, view.container.querySelector("button.type-filter-add") as FakeNode));
  };

  test("con el filtro Planta, buscar «b» solo lista las especies Planta cuyo nombre coincide", () => {
    const view = openWithFilter();
    expect(view.optionsList()).toHaveLength(4);
    addType(view, GRASS.id);
    act(() => typeInto(view.search(), "b"));
    expect(view.optionsList().map((o) => o.text)).toEqual(["Bulbasaur"]);
  });

  test("con el foco en el filtro de tipos, Escape cierra el desplegable y devuelve el foco al botón", () => {
    const view = openWithFilter();
    addType(view, GRASS.id);
    const chip = view.container.querySelector("button.type-chip") as FakeNode;
    act(() => pressKey(chip, "Escape"));
    expect(view.optionsList()).toHaveLength(0);
    expect(view.button().focused).toBe(true);
  });

  test("con el foco en el filtro de tipos, las flechas mueven la opción activa y devuelven el foco al buscador, donde Enter la elige", () => {
    const view = openWithFilter();
    addType(view, GRASS.id);
    const chip = view.container.querySelector("button.type-chip") as FakeNode;
    act(() => pressKey(chip, "ArrowDown"));
    expect(view.optionsList().map((o) => o.getAttribute("class")?.includes("active"))).toEqual([false, true]);
    act(() => pressKey(chip, "ArrowUp"));
    expect(view.optionsList().map((o) => o.getAttribute("class")?.includes("active"))).toEqual([true, false]);
    // Enter on a chip activates the chip, not an option
    act(() => pressKey(chip, "Enter"));
    expect(view.picked).toEqual([]);
    // an arrow hands the focus to the search box, where Enter chooses the highlighted option
    view.search().focused = false;
    act(() => pressKey(chip, "ArrowDown"));
    expect(view.search().focused).toBe(true);
    act(() => pressKey(view.search(), "Enter"));
    expect(view.picked).toEqual([114]);
  });

  test("sin tipos elegidos no se excluye nada y quitar el chip devuelve todas las especies", () => {
    const view = openWithFilter();
    addType(view, FIRE.id);
    expect(view.optionsList().map((o) => o.text)).toEqual(["Charmander"]);
    act(() => click(view.container, view.container.querySelector("button.type-chip") as FakeNode));
    expect(view.optionsList()).toHaveLength(4);
  });

  test("sin typeFilter el desplegable no ofrece selector de tipos", () => {
    const view = mount();
    view.open();
    expect(view.container.querySelector("select")).toBeNull();
  });
});
