import { describe, expect, it } from 'vitest';
import type { PhysicsBudget } from '../data/physics';
import { anyOutside, barSpan, factorChart, strongest, whiskerSpan } from './physicsFactors';

const budget: PhysicsBudget = {
  observed: 1.323,
  groups: [
    { id: 'albedo', contribution: 0.032 },
    { id: 'sealing', contribution: 1.971 },
    { id: 'geometry', contribution: -0.839 },
    { id: 'storage', contribution: 0 },
  ],
  other: 0.159,
  modelGap: 0.567,
  referenceState: -0.083,
  sample: null,
};

describe('factorChart', () => {
  it('orders the groups by size and keeps the totals apart', () => {
    const chart = factorChart(budget, 'en');
    expect(chart?.bars.map((bar) => bar.id)).toEqual(['sealing', 'geometry', 'albedo', 'storage']);
    expect(chart?.factors).toBeCloseTo(1.164, 3);
    expect(chart?.observed).toBe(1.323);
    expect(chart?.bars[0]?.hatch).toBe('built');
  });

  it('scales the axis to the largest bar or total with some room', () => {
    expect(factorChart(budget, 'en')?.scale).toBeCloseTo(1.971 * 1.1, 6);
  });

  it('moves a group left out into Other, so the parts still add up to the observed contrast', () => {
    const chart = factorChart(budget, 'en', new Set(['geometry', 'albedo']));
    expect(chart?.bars.map((bar) => bar.id)).toEqual(['sealing', 'storage']);
    expect(chart?.left.map((bar) => bar.id)).toEqual(['geometry', 'albedo']);
    expect(chart?.leftSum).toBeCloseTo(-0.807, 3);
    expect(chart?.other).toBeCloseTo(0.159 - 0.807, 3);
    expect((chart?.factors ?? 0) + (chart?.other ?? 0)).toBeCloseTo(budget.observed, 9);
    expect(chart?.observed).toBe(budget.observed);
  });

  it('adds up with nothing left out too', () => {
    const chart = factorChart(budget, 'en');
    expect(chart?.left).toEqual([]);
    expect((chart?.factors ?? 0) + (chart?.other ?? 0)).toBeCloseTo(1.164 + 0.159, 9);
  });

  it('has nothing to draw without groups', () => {
    expect(factorChart(null, 'en')).toBeNull();
    expect(factorChart({ ...budget, groups: [] }, 'en')).toBeNull();
  });
});

describe('ranges', () => {
  const ranged: PhysicsBudget = {
    ...budget,
    groups: [{ id: 'sealing', contribution: 1.971, range: [1.8, 2.4] }, ...budget.groups.slice(2)],
    otherRange: [-0.1, 0.5],
  };

  it('carries the range of each group to its bar, and that of Other to the chart', () => {
    const chart = factorChart(ranged, 'en');
    expect(chart?.bars.find((bar) => bar.id === 'sealing')?.range).toEqual([1.8, 2.4]);
    expect(chart?.bars.find((bar) => bar.id === 'geometry')?.range).toBeNull();
    expect(chart?.otherRange).toEqual([-0.1, 0.5]);
    expect(factorChart(budget, 'en')?.otherRange).toBeNull();
  });

  it('drops the range of Other once a group is moved into it, and keeps the whiskers of the bars', () => {
    const chart = factorChart(ranged, 'en', new Set(['geometry']));
    expect(chart?.otherRange).toBeNull();
    expect(chart?.other).toBeCloseTo(0.159 - 0.839, 6);
    expect(chart?.bars.find((bar) => bar.id === 'sealing')?.range).toEqual([1.8, 2.4]);
    expect(chart?.scale).toBeCloseTo(2.4 * 1.1, 6);
  });

  it('widens the axis to the longest whisker', () => {
    expect(factorChart(ranged, 'en')?.scale).toBeCloseTo(2.4 * 1.1, 6);
  });

  it('tells when an estimate lies outside its range', () => {
    expect(anyOutside([{ value: 1, range: [0.5, 1.5] }, { value: 0, range: null }])).toBe(false);
    expect(anyOutside([{ value: 0.032, range: [0.05, 0.08] }])).toBe(true);
  });
});

describe('whiskerSpan', () => {
  it('places the ends on the same axis as the bars', () => {
    expect(whiskerSpan([-1, 1], 2)).toEqual({ x1: 0.25, x2: 0.75 });
    const { x } = barSpan(-1, 2);
    expect(whiskerSpan([-1, 0], 2).x1).toBe(x);
  });

  it('keeps the ends on the chart', () => {
    expect(whiskerSpan([-5, 5], 2)).toEqual({ x1: 0, x2: 1 });
  });
});

describe('barSpan', () => {
  it('draws warming to the right of the middle and cooling to the left', () => {
    expect(barSpan(1, 2)).toEqual({ x: 0.5, width: 0.25 });
    expect(barSpan(-1, 2)).toEqual({ x: 0.25, width: 0.25 });
  });

  it('never runs past the edge', () => {
    expect(barSpan(10, 2)).toEqual({ x: 0.5, width: 0.5 });
  });
});

describe('strongest', () => {
  it('finds the strongest warming and cooling group, ignoring zeros', () => {
    const chart = factorChart(budget, 'en');
    const { warm, cool } = strongest(chart?.bars ?? []);
    expect(warm?.id).toBe('sealing');
    expect(cool?.id).toBe('geometry');
    expect(strongest([{ id: 'storage', label: '', hatch: '', value: 0 }])).toEqual({ warm: null, cool: null });
  });
});
