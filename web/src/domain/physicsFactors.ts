import type { CityPhysics, PhysicsBudget, Spread } from '../data/physics';
import type { Locale } from '../i18n/locale';
import { physicsGroupLabel } from './physics';

/**
 * The heat island split by physical factor, as the panel draws it (theory Eq. 54–59, 63): one bar per group of the
 * Shapley budget, the Other remainder kept apart, and the observed contrast they add up to.
 */

/** The hatch each physics group is drawn in: the same marks the statistical causes of the same kind use. */
export const GROUP_HATCH: Readonly<Record<string, string>> = {
  albedo: 'albedo',
  shade: 'tree',
  transpiration: 'ndvi',
  sealing: 'built',
  geometry: 'height',
  storage: 'flux-g',
  anthropogenic: 'volume',
  water: 'water_dist',
};

/** Contributions this small read as none: below the second decimal the chart prints. */
export const NEGLIGIBLE_K = 0.005;

export interface FactorBar {
  id: string;
  label: string;
  hatch: string;
  /** °C; positive warms the city against the ring. */
  value: number;
  /** Spread over the parameter refits, drawn as a whisker; absent in a file without it. */
  range?: Spread | null;
}

export interface FactorChart {
  bars: FactorBar[];
  /** Groups the reader left out of the attribution (app-spec 5, 8): not drawn, their contribution counted in Other. */
  left: FactorBar[];
  /** Their sum, °C, part of `other`. */
  leftSum: number;
  /** Sum of the groups drawn, °C. */
  factors: number;
  /** Observed minus the groups drawn: the budget's own remainder plus the groups left out. */
  other: number;
  /** Other's spread over the refits; null without one, or when groups were moved into Other. */
  otherRange: Spread | null;
  observed: number;
  /** Observed minus modelled contrast, part of Other; null when the file does not split Other. */
  modelGap: number | null;
  /** The contrast left with every group at the ring's value, the rest of Other. */
  referenceState: number | null;
  /** Half-width of the axis, °C: the largest bar or total, with room for its label. */
  scale: number;
}

/** Room past the longest bar, so its end is not at the edge of the chart. */
const SCALE_ROOM = 1.1;

const NOTHING_LEFT_OUT: ReadonlySet<string> = new Set();

/**
 * The groups by size, largest first, then the totals; null without a budget. A group in `excluded` is not drawn and its
 * contribution goes into Other, so the bars and Other still add up to the observed contrast.
 */
export function factorChart(budget: PhysicsBudget | null, locale: Locale, excluded: ReadonlySet<string> = NOTHING_LEFT_OUT): FactorChart | null {
  if (!budget || budget.groups.length === 0) return null;
  const all = [...budget.groups]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .map((group) => ({
      id: group.id,
      label: physicsGroupLabel(group.id, locale),
      hatch: GROUP_HATCH[group.id] ?? group.id,
      value: group.contribution,
      range: group.range ?? null,
    }));
  const bars = all.filter((bar) => !excluded.has(bar.id));
  const left = all.filter((bar) => excluded.has(bar.id));
  const sum = (list: readonly FactorBar[]) => list.reduce((total, bar) => total + bar.value, 0);
  const factors = sum(bars);
  const leftSum = sum(left);
  const other = budget.other + leftSum;
  // Other's range is that of the budget as written. With groups moved into it, it no longer holds (their ranges do not
  // add up): Other then gets no whisker, rather than a widened one.
  const otherRange = left.length === 0 ? (budget.otherRange ?? null) : null;
  const whiskerEnds = [...bars.flatMap((bar) => bar.range ?? []), ...(otherRange ?? [])].map(Math.abs);
  const extent = Math.max(...bars.map((bar) => Math.abs(bar.value)), Math.abs(other), Math.abs(budget.observed), Math.abs(factors), ...whiskerEnds);
  return {
    bars,
    left,
    leftSum,
    factors,
    other,
    otherRange,
    observed: budget.observed,
    modelGap: budget.modelGap,
    referenceState: budget.referenceState,
    scale: extent > 0 ? extent * SCALE_ROOM : 1,
  };
}

/** Where a bar starts and how wide it is, as shares of the chart's width, the axis in the middle. */
export function barSpan(value: number, scale: number): { x: number; width: number } {
  const half = Math.min(1, Math.abs(value) / scale) / 2;
  return value >= 0 ? { x: 0.5, width: half } : { x: 0.5 - half, width: half };
}

/** Where a range's whisker starts and ends, as shares of the chart's width, the axis in the middle; kept on the chart. */
export function whiskerSpan(range: Spread, scale: number): { x1: number; x2: number } {
  const at = (value: number) => Math.min(1, Math.max(0, 0.5 + value / scale / 2));
  return { x1: at(range[0]), x2: at(range[1]) };
}

/** True when some bar's estimate lies outside its own range: the final fit sits where no refit went. */
export function anyOutside(bars: readonly { value: number; range?: Spread | null }[]): boolean {
  return bars.some((bar) => bar.range != null && (bar.value < bar.range[0] || bar.value > bar.range[1]));
}

/** The group that warms the most and the one that cools the most, for the line over the chart. */
export function strongest(bars: readonly FactorBar[]): { warm: FactorBar | null; cool: FactorBar | null } {
  const warm = bars.filter((bar) => bar.value > NEGLIGIBLE_K).sort((a, b) => b.value - a.value)[0] ?? null;
  const cool = bars.filter((bar) => bar.value < -NEGLIGIBLE_K).sort((a, b) => a.value - b.value)[0] ?? null;
  return { warm, cool };
}

/** The three residuals of the theory (section 12), each in its own unit, never added together. */
export interface Residuals {
  /** Share of cells whose energy balance closed, 0–1. */
  closed: number | null;
  /** Observed minus modelled surface temperature, out of fold. */
  fit: { r2: number; mae: number; bias: number };
  /** The attribution remainder, °C. */
  other: number | null;
}

export function residuals(physics: CityPhysics): Residuals {
  return { closed: physics.converged, fit: physics.skill.physics, other: physics.budget?.other ?? null };
}
