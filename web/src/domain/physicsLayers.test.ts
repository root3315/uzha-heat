import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { columnAt, parseSeb, type SebCity } from '../data/seb';
import { aspectFromSkyView, areaWeighted, joinCells, MAX_ASPECT, meanWhere, solveCells, splitCells } from './physicsLayers';
import { KELVIN } from './seb/types';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

describe('aspectFromSkyView', () => {
  it('inverts the canyon sky view the pipeline uses, cos(atan(2·H/W))', () => {
    for (const hw of [0, 0.3, 1, 2.5]) expect(aspectFromSkyView(Math.cos(Math.atan(2 * hw)))).toBeCloseTo(hw, 9);
  });

  it('caps the deepest canyon and refuses what is not a sky view', () => {
    expect(aspectFromSkyView(0.01)).toBe(MAX_ASPECT);
    expect(Number.isNaN(aspectFromSkyView(0))).toBe(true);
    expect(Number.isNaN(aspectFromSkyView(1.2))).toBe(true);
    expect(Number.isNaN(aspectFromSkyView(Number.NaN))).toBe(true);
  });
});

describe('areaWeighted', () => {
  it('sums the tiles by their share and skips absent tiles, even without a value', () => {
    expect(areaWeighted([0.5, 0.5, 0], [100, 300, Number.NaN])).toBe(200);
  });
});

describe('meanWhere', () => {
  it('averages the finite values of the kept cells', () => {
    expect(meanWhere([1, 2, Number.NaN, 10], (cell) => cell < 3)).toBe(1.5);
    expect(Number.isNaN(meanWhere([Number.NaN], () => true))).toBe(true);
  });
});

describe('splitCells and joinCells', () => {
  it('splits the cells into even ranges that cover all of them once', () => {
    expect(splitCells(10, 3)).toEqual([
      [0, 3],
      [3, 7],
      [7, 10],
    ]);
    expect(splitCells(2, 8)).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(splitCells(5, 0)).toEqual([[0, 5]]);
  });
});

describe('Tashkent solved cell by cell', () => {
  const seb = parseSeb(read('../../public/data/seb-tashkent.json')) as SebCity;
  const physics = read('../../public/data/physics.json') as { tashkent: { fluxes: { inside: Record<string, number>; ring: Record<string, number> } } };
  const observed = new Float64Array(seb.cells).fill(40);
  const started = performance.now();
  const cells = solveCells(seb, observed);
  const ms = performance.now() - started;

  // On one thread in Node this takes 6–20 s, and over 50 s when the machine is busy; the bound only catches a hang or
  // a solver that has become many times slower. The browser splits it over workers (about 2 s).
  it('solves the whole city without hanging', () => {
    console.info(`solveCells: ${seb.cells} cells in ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(120_000);
  });

  it('gives the Python solver’s cell temperature on its check cells', () => {
    seb.check?.cells.forEach((cell, i) => expect((cells.tModel[cell] ?? 0) + KELVIN).toBeCloseTo(seb.check?.tCell[i] ?? 0, 3));
  });

  it('closes the balance in nearly every cell and leaves the rest empty', () => {
    const solved = cells.tModel.filter(Number.isFinite).length;
    expect(solved / seb.cells).toBeGreaterThan(0.99);
    for (let cell = 0; cell < seb.cells; cell++) {
      if (!Number.isFinite(cells.tModel[cell] ?? Number.NaN)) expect(Number.isNaN(cells.rn[cell])).toBe(true);
    }
  });

  it('averages to the fluxes the pipeline publishes for the city and the ring', () => {
    const rural = (cell: number) => columnAt(seb.cell.rural, cell) > 0.5;
    for (const [side, keep] of [
      ['inside', (cell: number) => !rural(cell)],
      ['ring', rural],
    ] as const) {
      for (const flux of ['rn', 'h', 'le', 'dqs', 'qf'] as const) {
        expect(Math.abs(meanWhere(cells[flux], keep) - (physics.tashkent.fluxes[side][flux] ?? 0))).toBeLessThan(2);
      }
    }
  });

  it('closes each cell: Rn + QF = H + LE + ΔQS', () => {
    for (let cell = 0; cell < seb.cells; cell += 97) {
      const rn = cells.rn[cell] ?? Number.NaN;
      if (!Number.isFinite(rn)) continue;
      const out = (cells.h[cell] ?? 0) + (cells.le[cell] ?? 0) + (cells.dqs[cell] ?? 0);
      expect(Math.abs(rn + (cells.qf[cell] ?? 0) - out)).toBeLessThan(0.2);
    }
  });

  it('splits net radiation into absorbed sunlight and net longwave: K* + L* = Rn, in each cell and over the city', () => {
    for (let cell = 0; cell < seb.cells; cell += 97) {
      const rn = cells.rn[cell] ?? Number.NaN;
      if (!Number.isFinite(rn)) {
        expect(Number.isNaN(cells.kStar[cell])).toBe(true);
        continue;
      }
      expect(Math.abs((cells.kStar[cell] ?? 0) + (cells.lStar[cell] ?? 0) - rn)).toBeLessThan(1e-6);
    }
    const all = () => true;
    const [kStar, lStar, rn] = [cells.kStar, cells.lStar, cells.rn].map((values) => meanWhere(values, all)) as [number, number, number];
    expect(Math.abs(Math.round(kStar) + Math.round(lStar) - Math.round(rn))).toBeLessThanOrEqual(1);
    // A summer overpass near noon: the sun is the big gain, the longwave a net loss.
    expect(kStar).toBeGreaterThan(rn);
    expect(lStar).toBeLessThan(0);
  });

  it('gives the same cells solved in parts and joined', () => {
    const parts = splitCells(300, 3).map(([from, to]) => solveCells(seb, observed.subarray(from, to), from, to));
    const joined = joinCells(parts, 300);
    const whole = solveCells(seb, observed, 0, 300);
    expect(Array.from(joined.tModel)).toEqual(Array.from(whole.tModel));
    expect(Array.from(joined.le)).toEqual(Array.from(whole.le));
    expect(Array.from(joined.hw)).toEqual(Array.from(whole.hw));
  });

  it('takes the gap as observed minus modelled, and the form straight from the inputs', () => {
    expect(cells.gap[0]).toBeCloseTo(40 - (cells.tModel[0] ?? 0), 9);
    expect(cells.svf[0]).toBe(columnAt(seb.cell.skyView, 0));
    const albedo = Array.from(cells.albedo).filter(Number.isFinite);
    expect(Math.min(...albedo)).toBeGreaterThanOrEqual(0.08 - 1e-9);
    expect(Math.max(...albedo)).toBeLessThanOrEqual(0.45 + 1e-9);
  });
});
