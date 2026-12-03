import { describe, expect, it } from 'vitest';
import type { PhysicsBudget } from '../data/physics';
import { barSpan, factorChart, strongest } from './physicsFactors';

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

  it('has nothing to draw without groups', () => {
    expect(factorChart(null, 'en')).toBeNull();
    expect(factorChart({ ...budget, groups: [] }, 'en')).toBeNull();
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
