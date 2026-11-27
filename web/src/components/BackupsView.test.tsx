import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "../api";
import { chooseFile, click, fakeContainer, installFakeDom, typeInto, type FakeNode } from "../fakeDom";
import { I18nContext, makeI18n } from "../I18nProvider";
import type { Language } from "../i18n";
import type { BackupManifest } from "../types";
import { BackupsView } from "./OtherViews";

const backup = (id: string, reason: BackupManifest["reason"], label: string | null = null): BackupManifest => ({
  id, titleId: "00040000001b5000", gameName: "Ultra Sol", version: "US", trainerName: "Ash", playTime: "1:00",
  createdUtc: "2026-01-01T10:00:00Z", reason, label,
});

const list = [backup("b-manual", "manual", "mía"), backup("b-imported", "imported", "Partida de Juan")];

const draw = (language: Language, backups: BackupManifest[]) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["backups", "s1"], backups);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={makeI18n(language, async () => {})}>
        <BackupsView gameId="s1" onRestored={() => {}} />
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
};

describe("the backups list", () => {
  test("AC-14: every row links to its export, for download, and imported backups say so in each language", () => {
    const es = draw("es", list);
    const en = draw("en", list);
    for (const html of [es, en]) {
      expect(html).toContain('href="/api/backups/b-manual/export"');
      expect(html).toContain('href="/api/backups/b-imported/export"');
      expect(html.match(/ download(=""| )/g)).toHaveLength(2);
    }
    expect(es).toContain("Importado");
    expect(en).toContain("Imported");
    expect(es).toContain("Exportar");
    expect(en).toContain("Export");
  });

  test("AC-16: with no file chosen the Import button is disabled", () => {
    for (const html of [draw("es", list), draw("en", [])]) {
      const button = html.match(/<button[^>]*>(?:<svg.*?<\/svg>)?(?:Importar|Import)<\/button>/)?.[0];
      expect(button).toBeDefined();
      expect(button).toContain("disabled");
    }
  });
});

describe("importing a backup file, mounted for real", () => {
  let restore = () => {};
  const real = { backups: api.backups, importBackup: api.importBackup };
  beforeAll(() => { restore = installFakeDom(); });
  afterAll(() => restore());
  afterEach(() => { api.backups = real.backups; api.importBackup = real.importBackup; });

  const mount = (answer: () => Promise<unknown>) => {
    const imports: { titleId: string; label: string; file: Blob }[] = [];
    let listed = 0;
    api.backups = (async () => { listed++; return list; }) as typeof api.backups;
    api.importBackup = (async (titleId: string, label: string, file: Blob) => {
      imports.push({ titleId, label, file });
      return answer();
    }) as typeof api.importBackup;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["backups", "s1"], list);
    const container = fakeContainer();
    const root = createRoot(container as never);
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nContext.Provider value={makeI18n("es", async () => {})}>
            <BackupsView gameId="s1" onRestored={() => {}} />
          </I18nContext.Provider>
        </QueryClientProvider>,
      );
    });
    const importButton = () => container.querySelectorAll("button").find((b) => b.text === "Importar") as FakeNode;
    const fileInput = () => container.querySelectorAll("input").find((i) => i.getAttribute("type") === "file") as FakeNode;
    const nameInput = () => container.querySelectorAll("input").find((i) => i.getAttribute("aria-label") === "Nombre del backup importado") as FakeNode;
    return {
      imports, listings: () => listed, importButton, fileInput, nameInput,
      choose: (file: File | null) => act(() => chooseFile(fileInput(), file)),
      type: (text: string) => act(() => typeInto(nameInput(), text)),
      pressImport: async () => { await act(async () => { click(container, importButton()); }); },
      disabled: () => importButton().getAttribute("disabled") !== null,
      text: () => container.text,
      value: () => (nameInput() as FakeNode & { value: string }).value,
    };
  };

  const zip = new File([new Uint8Array([80, 75])], "partida-de-juan.zip");

  test("AC-15: it sends the file, the game and the typed name, announces it, reloads the list and clears file and name", async () => {
    const view = mount(async () => ({}));
    const before = view.listings();
    view.choose(zip);
    view.type("Partida de Juan");
    expect(view.disabled()).toBe(false);

    await view.pressImport();

    expect(view.imports).toHaveLength(1);
    expect(view.imports[0].titleId).toBe("s1");
    expect(view.imports[0].label).toBe("Partida de Juan");
    expect(view.imports[0].file).toBe(zip);
    expect(view.text()).toContain("Backup importado");
    expect(view.listings()).toBeGreaterThan(before);
    expect(view.value()).toBe("");
    expect(view.disabled()).toBe(true);
  });

  test("AC-15: with no name typed the label is the file name without .zip", async () => {
    const view = mount(async () => ({}));
    view.choose(zip);

    await view.pressImport();

    expect(view.imports[0].label).toBe("partida-de-juan");
  });

  test("AC-15: when the API fails its error is shown and the file and name are kept", async () => {
    const view = mount(async () => { throw new Error("El archivo no es un archivo de backup válido de Poke Manager."); });
    view.choose(zip);
    view.type("Partida de Juan");

    await view.pressImport();

    expect(view.text()).toContain("El archivo no es un archivo de backup válido de Poke Manager.");
    expect(view.text()).not.toContain("Backup importado");
    expect(view.value()).toBe("Partida de Juan");
    expect(view.disabled()).toBe(false);
  });

  test("AC-15: while the import is running the button is disabled and a second click imports nothing more", async () => {
    let finish = () => {};
    const view = mount(() => new Promise((resolve) => { finish = () => resolve({}); }));
    view.choose(zip);

    await view.pressImport();
    expect(view.disabled()).toBe(true);
    await view.pressImport();
    expect(view.imports).toHaveLength(1);

    await act(async () => { finish(); });
    expect(view.imports).toHaveLength(1);
    expect(view.text()).toContain("Backup importado");
  });

  test("AC-16: without a file the Import button is disabled and does nothing", async () => {
    const view = mount(async () => ({}));
    expect(view.disabled()).toBe(true);

    await view.pressImport();

    expect(view.imports).toHaveLength(0);
  });
});
