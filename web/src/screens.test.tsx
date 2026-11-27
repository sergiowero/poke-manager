import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App, type AppStart } from "./App";
import { BackupsView } from "./components/OtherViews";
import { I18nContext, makeI18n } from "./I18nProvider";
import type { Language } from "./i18n";
import { errorNotice, keyNotice, savedNotice, noticeText } from "./message";
import { messagesReducer, noMessages, runBackup, runSave, type Messages, type MessagesAction } from "./flows";
import type { SaveInfo } from "./types";

const info = {
  version: "X", gameName: "Game", generation: 6, trainerName: "Ash", playTime: "1:00", boxCount: 1, boxSlotCount: 30,
  partyCount: 1, currentBox: 0, hasInventory: false, checksumsValid: true, dirty: true, language: "es", dittobaseGame: null,
} as unknown as SaveInfo;

function screen(language: Language, node: (client: QueryClient) => JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["status"], { azaharRunning: false, language });
  client.setQueryData(["games"], []);
  client.setQueryData(["info", "s1"], info);
  client.setQueryData(["backups", "s1"], []);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={makeI18n(language, async () => {})}>{node(client)}</I18nContext.Provider>
    </QueryClientProvider>,
  );
}

const openGame = (start: AppStart) => (language: Language) => screen(language, () => <App start={{ saveId: "s1", ...start }} />);

/** What the banners hold after running the same handlers the buttons run, with the real reducer. */
function store() {
  let state: Messages = noMessages;
  return {
    dispatch: (action: MessagesAction) => { state = messagesReducer(state, action); },
    get state() { return state; },
  };
}

describe("the open game screen", () => {
  test("the navigation has a Pokédex tab between Boxes and Battle in both languages", () => {
    for (const language of ["es", "en"] as const) {
      const nav = openGame({})(language).match(/<nav class="views">(.*?)<\/nav>/)![1];
      const tabs = [...nav.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<svg.*?<\/svg>/g, ""));
      expect(tabs.slice(0, 3)).toEqual([language === "es" ? "Cajas" : "Boxes", "Pokédex", language === "es" ? "Combate" : "Battle"]);
    }
  });

  test("the notice left by the Save handler is drawn in whichever language is active afterwards", async () => {
    const banners = store();
    await runSave(async () => ({ backup: { id: "b7" } }), banners.dispatch);
    const start = { notice: banners.state.notice, error: banners.state.error, canForce: banners.state.canForce };
    const es = openGame(start)("es");
    const en = openGame(start)("en");
    expect(es).toContain(noticeText(savedNotice({ id: "b7" }), "es")!);
    expect(en).toContain(noticeText(savedNotice({ id: "b7" }), "en")!);
    expect(en).not.toContain(noticeText(savedNotice({ id: "b7" }), "es")!);
  });

  test("a failed Save leaves the error and the Save anyway button, in the active language", async () => {
    const banners = store();
    await runSave(async () => { throw new Error("disk full"); }, banners.dispatch);
    const start = { notice: banners.state.notice, error: banners.state.error, canForce: banners.state.canForce };
    expect(openGame(start)("en")).toContain("Save anyway");
    expect(openGame(start)("es")).toContain("Guardar de todos modos");
    expect(openGame(start)("en")).toContain("disk full");
  });

  test("a save confirmation and the Save anyway button follow the active language", () => {
    const start = { notice: savedNotice({ id: "b7" }), error: errorNotice(new Error("disk full")), canForce: true };
    const es = openGame(start)("es");
    const en = openGame(start)("en");
    expect(es).toContain(noticeText(savedNotice({ id: "b7" }), "es")!);
    expect(en).toContain(noticeText(savedNotice({ id: "b7" }), "en")!);
    expect(noticeText(savedNotice({ id: "b7" }), "es")).not.toBe(noticeText(savedNotice({ id: "b7" }), "en"));
    expect(es).toContain("Guardar de todos modos");
    expect(en).toContain("Save anyway");
    expect(es).toContain("disk full");
    expect(en).toContain("disk full");
  });

  test("a plain save confirmation is drawn in the active language", () => {
    expect(openGame({ notice: savedNotice(null) })("en")).toContain("Game saved.");
    expect(openGame({ notice: savedNotice(null) })("es")).toContain("Partida guardada.");
  });

  test("the reload notice is drawn in the active language", () => {
    const start = { notice: keyNotice("app.reloaded") };
    expect(openGame(start)("en")).toContain(noticeText(start.notice, "en")!);
    expect(openGame(start)("es")).toContain(noticeText(start.notice, "es")!);
  });
});

describe("the backups screen", () => {
  test("the notice left by the Restore handler is drawn in whichever language is active afterwards", async () => {
    const banners = store();
    await runBackup(async () => {}, "backups.restored", banners.dispatch);
    const start = { notice: banners.state.notice, error: banners.state.error };
    const en = screen("en", () => <BackupsView gameId="s1" onRestored={() => {}} start={start} />);
    const es = screen("es", () => <BackupsView gameId="s1" onRestored={() => {}} start={start} />);
    expect(en).toContain(noticeText(keyNotice("backups.restored"), "en")!);
    expect(es).toContain(noticeText(keyNotice("backups.restored"), "es")!);
    expect(en).not.toContain(noticeText(keyNotice("backups.restored"), "es")!);
  });

  const backups = (language: Language, start: Parameters<typeof BackupsView>[0]["start"]) =>
    screen(language, () => <BackupsView gameId="s1" onRestored={() => {}} start={start} />);

  test("a notice is drawn in the active language", () => {
    const start = { notice: keyNotice("backups.restored") };
    const en = backups("en", start);
    const es = backups("es", start);
    expect(en).toContain(noticeText(start.notice, "en")!);
    expect(es).toContain(noticeText(start.notice, "es")!);
    expect(en).not.toContain(noticeText(start.notice, "es")!);
  });

  test("a server error stays on screen whatever the language", () => {
    const start = { error: errorNotice(new Error("sin permiso")) };
    expect(backups("en", start)).toContain("sin permiso");
    expect(backups("es", start)).toContain("sin permiso");
  });
});
