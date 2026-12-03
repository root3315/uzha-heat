import type { CityPhysics, PhysicsBudget } from '../data/physics';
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
    .map((group) => ({ id: group.id, label: physicsGroupLabel(group.id, locale), hatch: GROUP_HATCH[group.id] ?? group.id, value: group.contribution }));
  const bars = all.filter((bar) => !excluded.has(bar.id));
  const left = all.filter((bar) => excluded.has(bar.id));
  const sum = (list: readonly FactorBar[]) => list.reduce((total, bar) => total + bar.value, 0);
  const factors = sum(bars);
  const leftSum = sum(left);
  const other = budget.other + leftSum;
  const extent = Math.max(...bars.map((bar) => Math.abs(bar.value)), Math.abs(other), Math.abs(budget.observed), Math.abs(factors));
  return {
    bars,
    left,
    leftSum,
    factors,
    other,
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
