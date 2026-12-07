/** The base stat a bar fills completely; few species go past it, and those just show a full bar. */
export const MAX_BAR = 180;

/** A colour band for a base stat, from weak to outstanding. */
export function statTier(value: number): string {
  if (value < 60) return "dex-stat-low";
  if (value < 90) return "dex-stat-mid";
  if (value < 120) return "dex-stat-high";
  if (value < 150) return "dex-stat-top";
  return "dex-stat-elite";
}
