import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { editorKey, editorScopeReducer, initialEditorScope, transferInto, type EditorScope } from "./editorKey";
import { changeLanguage } from "./languageChange";
import { getLanguage, setCurrentLanguage } from "./i18n";
import type { SlotRef } from "./types";

const box = (b: number, slot: number): SlotRef => ({ kind: "box", box: b, slot });
const open = (slot: SlotRef): EditorScope => editorScopeReducer(initialEditorScope, { type: "select", slot });

describe("pokemon editor draft scope", () => {
  test("a language switch refetches the open pokemon in place and leaves the editor key alone, so unapplied edits are kept", async () => {
    setCurrentLanguage("es");
    const client = new QueryClient();
    const scope = open(box(0, 3));
    const before = editorKey(scope);
    let move = "Placaje (Tackle)";
    const fetchDetail = async () => ({ move });
    const observer = new QueryObserver(client, { queryKey: ["pokemon", "s1", "box", 0, 3], queryFn: fetchDetail });
    const stop = observer.subscribe(() => {});
    await client.fetchQuery({ queryKey: ["pokemon", "s1", "box", 0, 3], queryFn: fetchDetail });
    const seen: unknown[] = [];
    const watch = client.getQueryCache().subscribe((event) => {
      if (event.type === "removed") seen.push("removed");
    });

    move = "Tackle (Placaje)";
    await changeLanguage(client, async () => {}, "en");

    // Names are renewed under the same key and the cached entry is never thrown away, which is
    // what would remount the editor or show it empty; the scope has no way to move.
    expect(getLanguage()).toBe("en");
    expect(client.getQueryData(["pokemon", "s1", "box", 0, 3])).toEqual({ move: "Tackle (Placaje)" });
    expect(seen).toEqual([]);
    expect(editorKey(scope)).toBe(before);
    watch();
    stop();
    setCurrentLanguage("es");
  });

  test("selecting another slot changes the key", () => {
    const key = editorKey(open(box(0, 3)));
    expect(editorKey(open(box(0, 4)))).not.toBe(key);
    expect(editorKey(open(box(1, 3)))).not.toBe(key);
    expect(editorKey(open({ kind: "party", box: 0, slot: 3 }))).not.toBe(key);
  });

  test("a transfer into the open slot changes the key even though the slot is the same", () => {
    const scope = open(box(0, 3));
    const after = editorScopeReducer(scope, { type: "transferred", to: box(0, 3) });
    expect(after.selected).toEqual(box(0, 3));
    expect(editorKey(after)).not.toBe(editorKey(scope));
  });

  test("a transfer moves the selection to the destination with a new key", () => {
    const scope = open(box(0, 3));
    const after = editorScopeReducer(scope, { type: "transferred", to: box(0, 7) });
    expect(after.selected).toEqual(box(0, 7));
    expect(editorKey(after)).not.toBe(editorKey(open(box(0, 7))));
  });

  test("two transfers into the same slot give different keys", () => {
    const once = editorScopeReducer(open(box(0, 3)), { type: "transferred", to: box(0, 3) });
    const twice = editorScopeReducer(once, { type: "transferred", to: box(0, 3) });
    expect(editorKey(twice)).not.toBe(editorKey(once));
  });

  test("with nothing selected there is no editor", () => {
    expect(editorKey(initialEditorScope)).toBeNull();
    expect(editorKey(editorScopeReducer(open(box(0, 3)), { type: "select", slot: null }))).toBeNull();
  });
});

describe("transfer into a slot", () => {
  const seeded = () => {
    const client = new QueryClient();
    client.setQueryData(["pokemon", "s1", "box", 0, 3], { summary: "previous occupant" });
    client.setQueryData(["pokemon", "other", "box", 0, 3], { summary: "another save" });
    client.setQueryData(["info", "s1"], { dirty: true });
    return client;
  };

  test("a successful move drops the cached occupant of the save and reports a transfer to the destination", async () => {
    const client = seeded();
    const actions: unknown[] = [];
    await transferInto(client, (a) => actions.push(a), "s1", box(0, 3), async () => {});
    expect(client.getQueryData(["pokemon", "s1", "box", 0, 3])).toBeUndefined();
    expect(client.getQueryData(["pokemon", "other", "box", 0, 3])).toBeDefined();
    expect(client.getQueryData(["info", "s1"])).toBeDefined();
    expect(actions).toEqual([{ type: "transferred", to: box(0, 3) }]);
  });

  test("the remounted editor key is new and nothing cached is left to show", async () => {
    const client = seeded();
    let scope = open(box(0, 3));
    const before = editorKey(scope);
    await transferInto(client, (a) => { scope = editorScopeReducer(scope, a); }, "s1", box(0, 3), async () => {});
    expect(editorKey(scope)).not.toBe(before);
    expect(client.getQueryData(["pokemon", "s1", "box", 0, 3])).toBeUndefined();
  });

  test("a failed transfer keeps the cache and the scope", async () => {
    const client = seeded();
    const actions: unknown[] = [];
    await expect(transferInto(client, (a) => actions.push(a), "s1", box(0, 3), async () => { throw new Error("no"); })).rejects.toThrow("no");
    expect(client.getQueryData(["pokemon", "s1", "box", 0, 3])).toBeDefined();
    expect(actions).toEqual([]);
  });
});

/**
 * There is no DOM harness, so these read the component sources for the wiring that keeps drafts
 * alive across a language switch: the draft may only be dropped by a remount (a new `key`), never
 * by an effect reacting to fetched data, and App must go through the tested helpers.
 */
describe("draft wiring in the components", () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
  const editor = read("./components/PokemonEditor.tsx");
  const others = read("./components/OtherViews.tsx");
  const app = read("./App.tsx");
  const effectsResettingDraft = (source: string) => [...source.matchAll(/useEffect\(([\s\S]*?)\);/g)].filter((m) => /setDraft/.test(m[1]));

  test("the pokemon editor never resets its draft from an effect", () => {
    expect(effectsResettingDraft(editor)).toEqual([]);
  });

  test("the trainer draft is not reset by an effect, only by remounting per save", () => {
    expect(effectsResettingDraft(others)).toEqual([]);
    expect(app).toMatch(/<TrainerView key=\{saveId\}/);
  });

  test("App keys the editor by the editor scope and moves it through transferInto", () => {
    expect(app).toMatch(/<PokemonEditor key=\{editorKey\(scope\)/);
    const transfer = app.slice(app.indexOf("const transfer = async"), app.indexOf("if (!saveId || !info.data)"));
    expect(transfer).toContain("transferInto(");
    expect(transfer).not.toMatch(/type: "select"|setSelected/);
  });
});
