import { describe, expect, it } from 'vitest';
import type { CityDetail } from '../data/contract';
import { groupOf, groupShares, groupsPresent, islandBudget, keepContributions } from './factorGroups';

const detail = (shap: Record<string, number[]>) => ({ cells: { lst: [40, 50], shap } }) as unknown as CityDetail;

describe('groupShares', () => {
  it('sums members before taking the size, so opposite pulls inside a group cancel', () => {
    const shares = groupShares(detail({ ndvi: [2, -1], tree: [-2, 1], built: [1, 1] }), 'ru');
    expect(shares.map((g) => [g.id, g.meanAbs])).toEqual([['built', 1]]);
  });

  it('counts only the cells inside the outline when given a mask', () => {
    const shares = groupShares(detail({ ndvi: [3, 0], built: [0, 1] }), 'ru', [true, false]);
    expect(shares.map((g) => [g.id, g.share])).toEqual([['green', 1]]);
  });

  it('splits the mean magnitude between groups', () => {
    const shares = groupShares(detail({ ndvi: [3, 3], built: [1, 1] }), 'ru');
    expect(shares.map((g) => [g.id, g.share])).toEqual([
      ['green', 0.75],
      ['built', 0.25],
    ]);
  });
});

describe('islandBudget', () => {
  // Two cells inside, two around. The model: base 40 + SHAP; the satellite reads 1° more in the first city cell.
  const city = {
    cells: { lst: [46, 44, 40, 41], shap: { ndvi: [3, 2, 0, 0], built: [2, 1, 0, 1], albedo: [0, 0, 0, 0] } },
  } as unknown as CityDetail;
  const inside = [true, true, false, false];

  it('splits the mean difference between city and ring by group, and keeps what the model misses as Other', () => {
    const budget = islandBudget(city, 'en', inside, 1);
    expect(budget?.observed).toBeCloseTo(4.5);
    expect(budget?.groups.map((g) => [g.id, g.contribution])).toEqual([
      ['green', 2.5],
      ['built', 1],
      ['surface', 0],
    ]);
    expect(budget?.other).toBeCloseTo(1); // 4.5 observed − 3.5 explained
  });

  it('gives nothing with too few cells on a side', () => {
    expect(islandBudget(city, 'en', inside, 3)).toBeNull();
  });
});

describe('leaving factor groups out', () => {
  it('knows the group of each factor', () => {
    expect(groupOf('tree')).toBe('green');
    expect(groupOf('roads')).toBe('built');
    expect(groupOf('pop')).toBeNull();
    expect(groupsPresent(['albedo', 'ndvi'])).toEqual(['green', 'surface']);
  });

  it('moves what an excluded group carried into the left-over sum', () => {
    const contributions = { ndvi: 1.5, tree: -0.5, built: 2, albedo: 0.25 };
    const result = keepContributions(contributions, new Set(['green']));
    expect(result.kept).toEqual({ built: 2, albedo: 0.25 });
    expect(result.left).toBeCloseTo(1);
    expect(result.leftGroups).toEqual(['green']);
    const total = Object.values(result.kept).reduce((a, b) => a + b, 0) + result.left;
    expect(total).toBeCloseTo(3.25);
  });

  it('keeps everything with nothing excluded, and names only groups that had a factor', () => {
    expect(keepContributions({ built: 1 }, new Set())).toEqual({ kept: { built: 1 }, left: 0, leftGroups: [] });
    expect(keepContributions({ built: 1 }, new Set(['green'])).leftGroups).toEqual([]);
  });
});
