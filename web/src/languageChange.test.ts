import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { getLanguage, setCurrentLanguage } from "./i18n";
import { changeLanguage } from "./languageChange";

describe("language selector", () => {
  test("choosing English tells the server, switches the texts and reloads open data without touching the page", async () => {
    setCurrentLanguage("es");
    const client = new QueryClient();
    const calls: string[] = [];
    let moveName = "Placaje (Tackle)";
    let statusLoads = 0;
    client.setQueryData(["status"], { language: "es", games: 1 });
    const status = new QueryObserver(client, { queryKey: ["status"], queryFn: async () => { statusLoads++; return { language: "es" }; }, staleTime: Infinity });
    const detail = new QueryObserver(client, { queryKey: ["pokemon", "s1"], queryFn: async () => ({ move: moveName }) });
    const stop = [status.subscribe(() => {}), detail.subscribe(() => {})];
    await client.fetchQuery({ queryKey: ["pokemon", "s1"], queryFn: async () => ({ move: moveName }) });
    expect((client.getQueryData(["pokemon", "s1"]) as { move: string }).move).toBe("Placaje (Tackle)");

    moveName = "Tackle (Placaje)";
    await changeLanguage(client, async (language) => { calls.push(language); }, "en");

    expect(calls).toEqual(["en"]);
    expect(getLanguage()).toBe("en");
    expect((client.getQueryData(["status"]) as { language: string }).language).toBe("en");
    expect((client.getQueryData(["pokemon", "s1"]) as { move: string }).move).toBe("Tackle (Placaje)");
    expect(statusLoads).toBe(0);
    stop.forEach((unsubscribe) => unsubscribe());
    setCurrentLanguage("es");
  });

  test("when the server refuses the language nothing changes", async () => {
    setCurrentLanguage("es");
    const client = new QueryClient();
    client.setQueryData(["status"], { language: "es" });
    await expect(changeLanguage(client, async () => { throw new Error("400"); }, "en")).rejects.toThrow("400");
    expect(getLanguage()).toBe("es");
    expect((client.getQueryData(["status"]) as { language: string }).language).toBe("es");
  });
});
