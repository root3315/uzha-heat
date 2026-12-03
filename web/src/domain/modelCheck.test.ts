import { describe, expect, it } from 'vitest';
import { binShade, densityGrid, fitStats, scoresAgree } from './modelCheck';

describe('fitStats', () => {
  it('is perfect for a model that equals the satellite', () => {
    expect(fitStats([40, 42, 44], [40, 42, 44])).toEqual({ n: 3, r2: 1, mae: 0, bias: 0 });
  });

  it('measures error and bias as model minus satellite, skipping gaps', () => {
    const s = fitStats([40, 42, 44, Number.NaN], [41, 43, 45, 50]);
    expect(s?.n).toBe(3);
    expect(s?.bias).toBeCloseTo(1, 9);
    expect(s?.mae).toBeCloseTo(1, 9);
    expect(s?.r2).toBeCloseTo(1 - 3 / 8, 9);
  });

  it('needs two pairs', () => {
    expect(fitStats([40], [40])).toBeNull();
  });
});

describe('densityGrid', () => {
  it('counts every pair on a square grid with a common range', () => {
    const g = densityGrid([40, 41, 42, 43], [40, 41, 42, 43], 4);
    expect(g?.min).toBe(40);
    expect(g?.max).toBe(43);
    expect(g?.counts.reduce((a, b) => a + b, 0)).toBe(4);
    // On the diagonal only.
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (x !== y && x + 1 !== y && y + 1 !== x) expect(g?.counts[y * 4 + x]).toBe(0);
  });

  it('shades on a log scale and leaves empty bins blank', () => {
    expect(binShade(0, 10)).toBe(0);
    expect(binShade(10, 10)).toBeCloseTo(1, 9);
    expect(binShade(1, 1000)).toBeGreaterThan(0.08);
  });
});

describe('scoresAgree', () => {
  // Tashkent: held out from physics.json, and every cell as this browser solves it.
  const heldOut = { r2: 0.547, mae: 1.879, bias: 0.098 };

  it('agrees when the scores read the same as shown', () => {
    expect(scoresAgree(heldOut, { r2: 0.5455, mae: 1.871, bias: 0.142 })).toBe(true);
  });

  it('differs when any shown figure differs', () => {
    expect(scoresAgree(heldOut, { r2: 0.61, mae: 1.871, bias: 0.142 })).toBe(false);
    expect(scoresAgree(heldOut, { r2: 0.5455, mae: 1.7, bias: 0.142 })).toBe(false);
    expect(scoresAgree(heldOut, { r2: 0.5455, mae: 1.871, bias: -0.2 })).toBe(false);
  });
});
