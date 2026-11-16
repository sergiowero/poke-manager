const DEFAULT_API_PORT = "5177";

/** Where Vite forwards /api: the port `poke-manager serve --dev` announces, or the default API port. */
export function apiProxyTarget(env: Record<string, string | undefined>): string {
  return `http://localhost:${env.POKE_MANAGER_API_PORT || DEFAULT_API_PORT}`;
}
