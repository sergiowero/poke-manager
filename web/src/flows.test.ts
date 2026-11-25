import { afterEach, describe, expect, test } from "bun:test";
import { api, errorMessage } from "./api";
import { backupFlow, importLabel, messagesReducer, refreshSave, runBackup, runSave, saveFlow, type Messages, type MessagesAction } from "./flows";
import { setCurrentLanguage } from "./i18n";
import { errorNotice, noticeText, reloadedNotice, type Notice } from "./message";

const both = (notice: Notice | null) => [noticeText(notice, "es"), noticeText(notice, "en")];
const followsLanguage = (notice: Notice | null) => {
  const [es, en] = both(notice);
  expect(es).toBeTruthy();
  expect(en).toBeTruthy();
  expect(es).not.toBe(en);
};

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  setCurrentLanguage("es");
});

const answerWith = (response: () => Promise<Response>) => {
  globalThis.fetch = (() => response()) as unknown as typeof fetch;
};

async function caught(call: () => Promise<unknown>): Promise<unknown> {
  try {
    await call();
  } catch (e) {
    return e;
  }
  throw new Error("expected a failure");
}

describe("saving", () => {
  test("a save confirmation follows the active language, with or without a backup", async () => {
    const withBackup = await saveFlow(async () => ({ backup: { id: "b1" } }));
    followsLanguage(withBackup.notice);
    expect(withBackup.canForce).toBe(false);
    followsLanguage((await saveFlow(async () => ({ backup: null }))).notice);
  });

  test("a failed save keeps the server text and offers to force", async () => {
    const outcome = await saveFlow(async () => { throw new Error("disk full"); });
    expect(outcome.canForce).toBe(true);
    expect(outcome.notice).toBeNull();
    expect(both(outcome.error)).toEqual(["disk full", "disk full"]);
  });

  test("the reload notice follows the active language", () => followsLanguage(reloadedNotice()));
});

describe("backup actions", () => {
  test("a confirmation follows the active language", async () => {
    const outcome = await backupFlow(async () => {}, "backups.restored");
    expect(outcome.ok).toBe(true);
    followsLanguage(outcome.notice);
  });

  test("an action without confirmation shows nothing", async () => {
    expect(await backupFlow(async () => {})).toEqual({ ok: true, notice: null, error: null });
  });

  test("a failed action keeps the server text and is not ok", async () => {
    const outcome = await backupFlow(async () => { throw new Error("sin permiso"); }, "backups.restored");
    expect(outcome.ok).toBe(false);
    expect(outcome.notice).toBeNull();
    expect(both(outcome.error)).toEqual(["sin permiso", "sin permiso"]);
  });
});

describe("errors the page itself raises", () => {
  test("a connection error already on screen is in the new language after the switch", async () => {
    setCurrentLanguage("es");
    answerWith(() => Promise.reject(new TypeError("network")));
    const error = await caught(() => api.status());
    const spanish = errorMessage(error);
    followsLanguage(errorNotice(error));
    setCurrentLanguage("en");
    expect(errorMessage(error)).not.toBe(spanish);
    expect(noticeText(errorNotice(error), "en")).toBe(errorMessage(error));
    expect(noticeText(errorNotice(error), "es")).toBe(spanish);
  });

  test("a generic HTTP error is kept as a catalog key with its status, not as fixed text", async () => {
    answerWith(async () => new Response("<html>", { status: 502 }));
    const notice = errorNotice(await caught(() => api.status()));
    expect(notice).toEqual({ key: "error.generic", params: { status: 502 } });
    expect(noticeText(notice, "en")).toContain("502");
  });

  test("an error written by the server stays as received", async () => {
    answerWith(async () => new Response(JSON.stringify({ error: "Partida inexistente" }), { status: 404 }));
    const error = await caught(() => api.status());
    expect(both(errorNotice(error))).toEqual(["Partida inexistente", "Partida inexistente"]);
  });
});

describe("what the banners hold after a handler runs", () => {
  const run = <T,>(handler: (dispatch: (action: MessagesAction) => void) => Promise<T>) => async () => {
    let state: Messages = { error: errorNotice(new Error("old")), notice: reloadedNotice(), canForce: true };
    await handler((action) => { state = messagesReducer(state, action); });
    return state;
  };

  test("saving replaces whatever was showing with the confirmation, kept as a key", async () => {
    const state = await run((d) => runSave(async () => ({ backup: { id: "b1" } }), d))();
    expect(state.error).toBeNull();
    expect(state.canForce).toBe(false);
    followsLanguage(state.notice);
  });

  test("a failed save keeps the server error and offers to force", async () => {
    const state = await run((d) => runSave(async () => { throw new Error("disk full"); }, d))();
    expect(state.notice).toBeNull();
    expect(state.canForce).toBe(true);
    expect(both(state.error)).toEqual(["disk full", "disk full"]);
  });

  test("a backup action leaves its confirmation as a key and no force button", async () => {
    const state = await run((d) => runBackup(async () => {}, "backups.created", d))();
    expect(state.error).toBeNull();
    expect(state.canForce).toBe(false);
    followsLanguage(state.notice);
  });

  test("dismissing the error keeps the notice and dismissing the notice keeps the error", () => {
    const state = { error: errorNotice(new Error("x")), notice: reloadedNotice(), canForce: false };
    expect(messagesReducer(state, { type: "dismissError" }).notice).toBe(state.notice);
    expect(messagesReducer(state, { type: "dismissNotice" }).error).toBe(state.error);
  });
});

describe("naming an imported backup", () => {
  test("the typed name wins, trimmed", () => expect(importLabel("  Partida de Juan ", "x.zip")).toBe("Partida de Juan"));

  test("an empty or blank name falls back to the file name without the .zip extension", () => {
    expect(importLabel("", "Partida de Juan.zip")).toBe("Partida de Juan");
    expect(importLabel("   ", "copia.final.ZIP")).toBe("copia.final");
    expect(importLabel("", "sin-extension")).toBe("sin-extension");
  });
});

describe("refresh after an edit of the save", () => {
  test("AC-2: refreshing after an edit invalidates the Pokédex query of the open save", () => {
    const invalidated: unknown[] = [];
    refreshSave({ invalidateQueries: ((filters: unknown) => { invalidated.push(filters); return Promise.resolve(); }) as never }, "s1");
    expect(invalidated).toContainEqual({ queryKey: ["pokedex", "s1"] });
    expect(invalidated).toContainEqual({ queryKey: ["boxes", "s1"] });
    expect(invalidated).toContainEqual({ queryKey: ["games"] });
  });
});
