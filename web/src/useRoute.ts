import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { formatRoute, parseRoute, type Route } from "./routes";

/** The browser history as the app uses it; tests inject a memory one. */
export interface Router {
  path(): string;
  /** The query string of the current entry ("?a=b", or "" when there is none). */
  search(): string;
  /** The path of the entry the current one was reached from by navigating inside the app, if any. */
  previous(): string | null;
  /** Adds a history entry. */
  push(path: string): void;
  /** Corrects the current entry without adding one. */
  replace(path: string): void;
  back(): void;
  subscribe(listener: () => void): () => void;
}

/** The part of `window` the browser router needs. */
export interface HistoryWindow {
  location: { pathname: string; search: string };
  history: { state: unknown; pushState(state: unknown, title: string, url: string): void; replaceState(state: unknown, title: string, url: string): void; back(): void };
  addEventListener(type: "popstate", listener: () => void): void;
  removeEventListener(type: "popstate", listener: () => void): void;
}

const fromOf = (state: unknown): string | null =>
  typeof state === "object" && state !== null && typeof (state as { from?: unknown }).from === "string" ? (state as { from: string }).from : null;

export function browserRouter(win: HistoryWindow): Router {
  const listeners = new Set<() => void>();
  return {
    path: () => win.location.pathname,
    search: () => win.location.search,
    previous: () => fromOf(win.history.state),
    push: (path) => { win.history.pushState({ from: win.location.pathname }, "", path); notifyAll(listeners); },
    replace: (path) => { win.history.replaceState({ from: fromOf(win.history.state) }, "", path); notifyAll(listeners); },
    back: () => win.history.back(),
    subscribe: (listener) => {
      listeners.add(listener);
      win.addEventListener("popstate", listener);
      return () => { listeners.delete(listener); win.removeEventListener("popstate", listener); };
    },
  };
}

const notifyAll = (all: Set<() => void>) => all.forEach((listener) => listener());

/** A history that lives in memory, for tests and for a page without a real `window.history`. */
export function memoryRouter(initial = "/"): Router & { entries: readonly string[] } {
  const split = (url: string) => { const at = url.indexOf("?"); return at < 0 ? { path: url, search: "" } : { path: url.slice(0, at), search: url.slice(at) }; };
  let entries: { path: string; search: string; from: string | null }[] = [{ ...split(initial), from: null }];
  let index = 0;
  const subscribers = new Set<() => void>();
  const notify = () => notifyAll(subscribers);
  return {
    get entries() { return entries.map((entry) => entry.path); },
    path: () => entries[index].path,
    search: () => entries[index].search,
    previous: () => entries[index].from,
    push: (path) => {
      entries = [...entries.slice(0, index + 1), { ...split(path), from: entries[index].path }];
      index++;
      notify();
    },
    replace: (path) => { entries = entries.map((entry, i) => (i === index ? { ...entry, ...split(path) } : entry)); notify(); },
    back: () => { if (index > 0) { index--; notify(); } },
    subscribe: (listener) => { subscribers.add(listener); return () => { subscribers.delete(listener); }; },
  };
}

const defaultRouter = (): Router => {
  const win = (globalThis as { window?: Partial<HistoryWindow> }).window;
  return win?.history && win.location ? browserRouter(win as HistoryWindow) : memoryRouter();
};

export const RouterContext = createContext<Router | null>(null);

/** The router in use: the one provided above, or else one of this component's own. */
export function useRouter(): Router {
  const provided = useContext(RouterContext);
  const [own] = useState(() => provided ?? defaultRouter());
  return provided ?? own;
}

export interface RouteState {
  route: Route;
  /** The raw URL path, which differs from `formatRoute(route)` when the URL had to be interpreted. */
  path: string;
  navigate(route: Route): void;
  /** Changes the URL without a history entry. */
  correct(route: Route): void;
  /** Goes back when the previous entry is `fallback`, otherwise navigates to it. */
  goBackTo(fallback: Route): void;
}

export function useRoute(): RouteState {
  const router = useRouter();
  const path = useSyncExternalStore(router.subscribe, router.path, router.path);
  const actions = useMemo(() => ({
    navigate: (route: Route) => { if (formatRoute(route) !== router.path()) router.push(formatRoute(route)); },
    correct: (route: Route) => { if (formatRoute(route) !== router.path()) router.replace(formatRoute(route)); },
    goBackTo: (fallback: Route) => {
      if (router.previous() === formatRoute(fallback)) router.back();
      else router.push(formatRoute(fallback));
    },
  }), [router]);
  const route = useMemo(() => parseRoute(path), [path]);
  return { route, path, ...actions };
}
