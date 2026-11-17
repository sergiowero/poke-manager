import { dangerPill } from "../matchup";
import type { MessageKey, Params } from "../i18n";

/** «Takes ×N» badge for a party member the target's types hit super-effectively; nothing below ×2. */
export function DangerPill({ defenseFactor, t }: { defenseFactor: number; t: (key: MessageKey, params?: Params) => string }) {
  const pill = dangerPill(defenseFactor, t);
  if (!pill) return null;
  return <span className="danger-pill" role="img" title={pill.label} aria-label={pill.label}>{pill.text}</span>;
}
