import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePhysics } from '../data/physics';
import { columnAt, parseSeb } from '../data/seb';
import { MEASURE_IDS, measureArea, type BaselineCache, type MeasureId } from './areaMeasures';

const data = join(__dirname, '../../public/data');
const sebPath = join(data, 'seb-tashkent.json');
const physicsPath = join(data, 'physics.json');

/**
 * The city-wide scenarios of physics.json come from the pipeline's solver over every cell inside the outline. Drawing
 * the whole city as the area must give the same numbers from the browser's port. Not to the last digit: the pipeline
 * counts a cell only when every tile closed its balance (absent tiles too), the browser only the tiles the cell has,
 * and the two solvers reach the same tolerance by different float paths. Measured gaps are under 0.01 K.
 *
 * Cool roofs run over every cell of the city; the other five over every 4th cell (a whole city each is half a
 * minute), which samples the city mean to well inside the tolerance.
 */
describe.runIf(existsSync(sebPath) && existsSync(physicsPath))('a measure over the whole city matches physics.json', () => {
  const seb = parseSeb(JSON.parse(readFileSync(sebPath, 'utf-8')))!;
  const city = parsePhysics(JSON.parse(readFileSync(physicsPath, 'utf-8'))).tashkent!;
  const inside = Array.from({ length: seb.cells }, (_, cell) => columnAt(seb.cell.rural, cell) < 0.5);
  const cityCells = inside.flatMap((isIn, cell) => (isIn ? [cell] : []));
  const cache: BaselineCache = new Map();
  const scenario = (id: MeasureId) => city.scenarios.find((s) => s.id === id)!;

  it('cool roofs over every cell: within 0.1 °C on the treated roofs, the area and the city', () => {
    const { settings, treated, whole, areaShare } = scenario('cool_roofs');
    const result = measureArea(seb, cityCells, (cell) => inside[cell] ?? false, cityCells.length, 'cool_roofs', settings, cache);
    expect(Math.abs(result.area - whole.mid)).toBeLessThan(0.1);
    expect(Math.abs(result.city - whole.mid)).toBeLessThan(0.1);
    expect(Math.abs((result.treated ?? NaN) - (treated?.mid ?? NaN))).toBeLessThan(0.1);
    expect(Math.abs(result.treatedShare - (areaShare ?? NaN))).toBeLessThan(0.005);
    expect(result.cityShare).toBeGreaterThan(0.99);
  }, 120_000);

  const sample = cityCells.filter((_, k) => k % 4 === 0);
  for (const id of MEASURE_IDS.filter((m) => m !== 'cool_roofs')) {
    it(`${id} over every 4th cell: within 0.1 °C`, () => {
      const { settings, treated, whole } = scenario(id);
      const result = measureArea(seb, sample, (cell) => inside[cell] ?? false, sample.length, id, settings, cache);
      expect(Math.abs(result.area - whole.mid)).toBeLessThan(0.1);
      if (treated) expect(Math.abs((result.treated ?? NaN) - treated.mid)).toBeLessThan(0.1);
    }, 60_000);
  }
});
