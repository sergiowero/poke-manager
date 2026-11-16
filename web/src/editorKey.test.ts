import { describe, expect, test } from "bun:test";
import { editorKey } from "./editorKey";
import type { SlotRef } from "./types";

const box = (b: number, slot: number): SlotRef => ({ kind: "box", box: b, slot });

describe("pokemon editor draft scope", () => {
  test("is the same while the language changes, so unapplied edits are kept", () => {
    // A language switch only refetches data: neither the slot nor the transfer revision move.
    expect(editorKey(box(0, 3), 0)).toBe(editorKey(box(0, 3), 0));
  });

  test("changes when another slot is selected", () => {
    expect(editorKey(box(0, 3), 0)).not.toBe(editorKey(box(0, 4), 0));
    expect(editorKey(box(0, 3), 0)).not.toBe(editorKey(box(1, 3), 0));
    expect(editorKey(box(0, 3), 0)).not.toBe(editorKey({ kind: "party", box: 0, slot: 3 }, 0));
  });

  test("changes when a transfer puts another Pokémon in the open slot", () => {
    expect(editorKey(box(0, 3), 0)).not.toBe(editorKey(box(0, 3), 1));
  });
});
