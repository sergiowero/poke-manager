import type { QueryClient } from "@tanstack/react-query";
import { setCurrentLanguage, type Language } from "./i18n";

/**
 * What the header selector does: tell the server, switch the page texts and load every
 * server-side query again so names, errors and data arrive in the new language.
 */
export async function changeLanguage(
  client: QueryClient,
  put: (language: Language) => Promise<unknown>,
  next: Language,
): Promise<void> {
  await put(next);
  setCurrentLanguage(next);
  client.setQueryData(["status"], (old: unknown) => (old ? { ...(old as object), language: next } : old));
  await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "status" });
}
