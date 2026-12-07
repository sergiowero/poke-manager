import { MAX_BAR, statTier } from "../statTier";

/** Order of the six stats around the hexagon, clockwise from the top: HP, Attack, Defense, Speed, Sp. Def, Sp. Atk. */
export const RADAR_ORDER = [0, 1, 2, 5, 4, 3];

const SIZE = 260;
const CENTER_X = SIZE / 2;
const CENTER_Y = 124;
const RADIUS = 78;
const RINGS = [0.25, 0.5, 0.75, 1];

/** The point at `fraction` of the radius on the axis of the `index`-th corner (0 = top). */
export function radarPoint(index: number, fraction: number): [number, number] {
  const angle = -Math.PI / 2 + (index * Math.PI) / 3;
  return [CENTER_X + Math.cos(angle) * RADIUS * fraction, CENTER_Y + Math.sin(angle) * RADIUS * fraction];
}

const polygon = (fractions: number[]) =>
  fractions.map((fraction, index) => radarPoint(index, fraction).map((n) => n.toFixed(1)).join(",")).join(" ");

/**
 * Base stats as a hexagon (pure SVG): one axis per stat, scaled to the same maximum as the stat bars, with the total
 * in the middle. The whole chart is one image for assistive technology, labelled with every value.
 */
export function StatRadar({ values, names, totalLabel, label }: {
  /** The six base stats in the game's order (HP, Atk, Def, SpA, SpD, Spe). */
  values: number[];
  /** Their names, same order. */
  names: string[];
  totalLabel: string;
  label: string;
}) {
  const total = values.reduce((sum, value) => sum + value, 0);
  const fractions = RADAR_ORDER.map((stat) => Math.min(1, (values[stat] ?? 0) / MAX_BAR));
  return (
    <svg className="stat-radar" viewBox={`-24 0 ${SIZE + 48} 250`} role="img" aria-label={label}>
      {RINGS.map((ring) => <polygon key={ring} className="stat-radar-ring" points={polygon(RADAR_ORDER.map(() => ring))} />)}
      {RADAR_ORDER.map((_, index) => {
        const [x, y] = radarPoint(index, 1);
        return <line key={index} className="stat-radar-axis" x1={CENTER_X} y1={CENTER_Y} x2={x.toFixed(1)} y2={y.toFixed(1)} />;
      })}
      <polygon className="stat-radar-shape" points={polygon(fractions)} />
      {RADAR_ORDER.map((stat, index) => {
        const [x, y] = radarPoint(index, fractions[index]!);
        return <circle key={stat} className={`stat-radar-dot ${statTier(values[stat] ?? 0)}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={3.2} />;
      })}
      {RADAR_ORDER.map((stat, index) => {
        const [x, y] = radarPoint(index, 1.24);
        const anchor = Math.abs(x - CENTER_X) < 1 ? "middle" : x > CENTER_X ? "start" : "end";
        return (
          <text key={stat} x={x.toFixed(1)} y={y.toFixed(1)} textAnchor={anchor} className="stat-radar-label" aria-hidden="true">
            <tspan className="stat-radar-name">{names[stat] ?? ""}</tspan>
            <tspan x={x.toFixed(1)} dy="1.15em" className="stat-radar-value">{values[stat] ?? 0}</tspan>
          </text>
        );
      })}
      <text x={CENTER_X} y={CENTER_Y - 2} textAnchor="middle" className="stat-radar-total" aria-hidden="true">{total}</text>
      <text x={CENTER_X} y={CENTER_Y + 13} textAnchor="middle" className="stat-radar-total-label" aria-hidden="true">{totalLabel}</text>
    </svg>
  );
}
