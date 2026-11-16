import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { editorKey, editorScopeReducer, initialEditorScope, type EditorScope } from "./editorKey";
import { changeLanguage } from "./languageChange";
import { setCurrentLanguage } from "./i18n";
import type { SlotRef } from "./types";

const box = (b: number, slot: number): SlotRef => ({ kind: "box", box: b, slot });
const open = (slot: SlotRef): EditorScope => editorScopeReducer(initialEditorScope, { type: "select", slot });

describe("pokemon editor draft scope", () => {
  test("a language switch leaves the editor key alone, so unapplied edits are kept", async () => {
    const scope = open(box(0, 3));
    const before = editorKey(scope);
    setCurrentLanguage("es");
    await changeLanguage(new QueryClient(), async () => {}, "en");
    // The switch only refetches data; it has no way to move the scope.
    expect(editorKey(scope)).toBe(before);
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
