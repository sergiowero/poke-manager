import { describe, expect, test } from "bun:test";
import { copyName } from "./copyName";

describe("copied name", () => {
  test("species and form are joined with ' · ' (Vulpix de Alola)", () => {
    expect(copyName("Vulpix", "Alola")).toBe("Vulpix · Alola");
  });

  test("an empty, missing or blank form name leaves only the species", () => {
    expect(copyName("Bulbasaur", "")).toBe("Bulbasaur");
    expect(copyName("Bulbasaur", null)).toBe("Bulbasaur");
    expect(copyName("Bulbasaur", undefined)).toBe("Bulbasaur");
    expect(copyName("Bulbasaur", "  ")).toBe("Bulbasaur");
  });
});
