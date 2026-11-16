import { describe, expect, test } from "bun:test";
import { apiProxyTarget } from "./apiProxy";

describe("apiProxyTarget", () => {
  test("points at the API port announced by `serve --dev`", () => {
    expect(apiProxyTarget({ POKE_MANAGER_API_PORT: "6000" })).toBe("http://localhost:6000");
  });

  test("falls back to the default API port 5177", () => {
    expect(apiProxyTarget({})).toBe("http://localhost:5177");
  });

  test("ignores an empty value", () => {
    expect(apiProxyTarget({ POKE_MANAGER_API_PORT: "" })).toBe("http://localhost:5177");
  });
});
