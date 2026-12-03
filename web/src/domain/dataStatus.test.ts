import { describe, expect, it } from 'vitest';
import { coverage, INPUTS, inputRows } from './dataStatus';

describe('inputRows', () => {
  it('lists every input once, labelled', () => {
    const rows = inputRows({ night: true, physics: true, population: true });
    expect(rows.map((r) => r.id)).toEqual([...INPUTS]);
    expect(rows.find((r) => r.id === 'lst')?.status).toBe('observed');
    expect(rows.find((r) => r.id === 'humanHeat')?.status).toBe('estimated');
    expect(rows.find((r) => r.id === 'aerosols')?.status).toBe('missing');
  });

  it('marks what a city lacks as missing rather than dropping it', () => {
    const rows = inputRows({ night: false, physics: false, population: false });
    for (const id of ['night', 'fluxes', 'humanHeat', 'watering', 'population']) expect(rows.find((r) => r.id === id)?.status).toBe('missing');
    expect(rows.find((r) => r.id === 'contributions')?.status).toBe('modelled');
  });
});

describe('coverage', () => {
  it('counts valid cells by side and never counts a gap as valid', () => {
    expect(coverage([40, Number.NaN, 42, 41], [true, true, false, true])).toEqual({ cells: 4, valid: 3, inside: 2, ring: 1, share: 0.75 });
  });

  it('is empty without cells', () => {
    expect(coverage([], []).share).toBe(0);
  });
});
