import { dangerPill } from "../matchup";

/** «Recibe ×N» badge for a party member the target's types hit super-effectively; nothing below ×2. */
export function DangerPill({ defenseFactor }: { defenseFactor: number }) {
  const pill = dangerPill(defenseFactor);
  if (!pill) return null;
  return <span className="danger-pill" role="img" title={pill.label} aria-label={pill.label}>{pill.text}</span>;
}
