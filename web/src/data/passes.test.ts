import { describe, expect, it } from 'vitest';
import { parsePasses } from './passes';

const pass = { time: '2026-11-03T05:52:31Z', platform: 'landsat-8', cloudPct: 17, mean: 19.2, r: 0.73, hotKept: 80, cellsSeen: 67, values: [18.4, null, 19.9] };
const file = { format: 'uzha-passes-1', product: 'Landsat 8/9', summerPeriod: 'июнь–август 2023–2025', cells: 3, hotShare: 0.1, passes: [pass] };

describe('parsePasses', () => {
  it('reads the passes, an unseen cell as NaN', () => {
    const parsed = parsePasses(file, 3);
    expect(parsed.passes[0]?.r).toBe(0.73);
    expect(Array.from(parsed.passes[0]?.values ?? [])).toEqual([Math.fround(18.4), Number.NaN, Math.fround(19.9)]);
  });

  it('refuses a file made for another set of cells', () => {
    expect(() => parsePasses(file, 4)).toThrow(/3 cells/);
    expect(() => parsePasses({ ...file, passes: [{ ...pass, values: [1, 2] }] }, 3)).toThrow(/passes\[0\]\.values/);
  });

  it('keeps a missing r as unknown rather than zero', () => {
    expect(parsePasses({ ...file, passes: [{ ...pass, r: null }] }, 3).passes[0]?.r).toBeNaN();
  });
});
