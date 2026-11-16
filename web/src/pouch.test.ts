import { describe, expect, test } from "bun:test";
import { relabelSlots } from "./pouch";

const slot = (item: number, name: string, count: number) => ({ item, name, spriteKey: "k", count, maxCount: 99, helpUrl: null });

describe("pending pouch edits when the language changes", () => {
  test("keep their items and counts but take the names of the new language", () => {
    const pending = [slot(1, "Potion (Poción)", 7), slot(2, "Antidote (Antídoto)", 3)];
    const legal = [
      { id: 1, name: "Poción (Potion)", spriteKey: "k" },
      { id: 2, name: "Antídoto (Antidote)", spriteKey: "k" },
    ];
    const result = relabelSlots(pending, legal);
    expect(result.map((r) => [r.item, r.name, r.count])).toEqual([[1, "Poción (Potion)", 7], [2, "Antídoto (Antidote)", 3]]);
  });

  test("an item missing from the legal list keeps its name", () => {
    expect(relabelSlots([slot(9, "Mystery", 1)], [])[0].name).toBe("Mystery");
  });
});
