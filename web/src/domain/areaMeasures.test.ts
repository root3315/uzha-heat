import { describe, expect, it } from 'vitest';
import { addCell, applyMeasure, DEFAULT_SETTINGS, dialDefault, emptyTotals, MEASURE_DIALS, MEASURE_IDS, summarise, withDial, type MeasureId } from './areaMeasures';
import { TILE, type CellInputs } from './seb/types';

/** A dense city block: roofs, roads, paving, a little greenery and bare ground. */
const BLOCK: CellInputs = {
  fraction: [0.08, 0.07, 0.05, 0.35, 0.2, 0.25, 0.0],
  albedo: [0.16, 0.21, 0.25, 0.15, 0.1, 0.18, 0.08],
  emissivity: [0.98, 0.95, 0.93, 0.91, 0.95, 0.9, 0.96],
  shade: [0.0, 0.3, 0.2, 0.0, 0.35, 0.3, 0.0],
  skyView: 0.6,
  z0m: 1.2,
  zd: 8.0,
  soilMoisture: 0.15,
  irrigated: false,
  ohm: Array.from({ length: 7 }, () => [0.3, 0.3, -30] as const),
  qf: 25.0,
  rural: false,
};

/** Open ground: no roofs, roads or paving, no human-made heat. */
const FIELD: CellInputs = { ...BLOCK, fraction: [0.3, 0.6, 0.1, 0, 0, 0, 0], qf: 0 };

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const apply = (id: MeasureId, settings: Record<string, unknown> = {}, inputs = BLOCK) => applyMeasure(id, { ...DEFAULT_SETTINGS[id], ...settings }, inputs);

describe('a measure on one cell', () => {
  it.each(MEASURE_IDS)('%s keeps the tile shares summing to 1 and treats a share of the cell', (id) => {
    const { inputs, patches } = apply(id);
    expect(sum(inputs.fraction)).toBeCloseTo(1, 12);
    const treated = sum(patches.map((p) => p.area));
    expect(treated).toBeGreaterThan(0);
    expect(treated).toBeLessThanOrEqual(1);
  });

  it.each(MEASURE_IDS)('%s leaves a cell it cannot apply to alone', (id) => {
    const { inputs, patches } = apply(id, {}, FIELD);
    if (id === 'trees') {
      // Bare ground is a source of new canopy.
      expect(patches.map((p) => p.before)).toEqual(['bare']);
      return;
    }
    expect(patches).toEqual([]);
    expect(inputs).toBe(FIELD);
  });

  it('cool roofs never darken a roof that is already brighter', () => {
    const bright = { ...BLOCK, albedo: BLOCK.albedo.map((a, k) => (k === TILE.roof ? 0.7 : a)) };
    expect(apply('cool_roofs', { albedo: 0.55 }, bright).inputs.albedo[TILE.roof]).toBe(0.7);
    expect(apply('cool_roofs', { albedo: 0.55 }).inputs.albedo[TILE.roof]).toBe(0.55);
    expect(apply('cool_roofs').patches).toEqual([{ area: 0.35, before: 'roof', after: 'roof' }]);
  });

  it('cool pavements treat roads only, as the city-wide scenario does', () => {
    const { inputs, patches } = apply('cool_pavements', { albedo: 0.3, tiles: ['road'] });
    expect(inputs.albedo[TILE.road]).toBe(0.3);
    expect(inputs.albedo[TILE.paved]).toBe(BLOCK.albedo[TILE.paved]);
    expect(patches).toEqual([{ area: 0.2, before: 'road', after: 'road' }]);
  });

  it('trees take the canopy from paving and bare ground in proportion, capped at what is there', () => {
    const { inputs, patches } = apply('trees', { share: 0.1, source: ['paved', 'bare'] });
    expect(inputs.fraction[TILE.tree]).toBeCloseTo(0.18, 12);
    expect(patches.map((p) => [p.before, p.area])).toEqual([
      ['paved', (0.1 * 0.25) / 0.3],
      ['bare', (0.1 * 0.05) / 0.3],
    ]);
    const capped = apply('trees', { share: 0.5, source: ['paved', 'bare'] });
    expect(capped.inputs.fraction[TILE.paved]).toBe(0);
    expect(sum(capped.patches.map((p) => p.area))).toBeCloseTo(0.3, 12);
  });

  it('green roofs and permeable paving move the share to grass', () => {
    const green = apply('green_roofs', { share: 0.5 });
    expect(green.inputs.fraction[TILE.roof]).toBeCloseTo(0.175, 12);
    expect(green.patches).toEqual([{ area: 0.175, before: 'roof', after: 'grass' }]);
    expect(green.inputs.irrigated).toBe(true);
    const paving = apply('permeable', { share: 0.5, to: 'grass' });
    expect(paving.inputs.fraction[TILE.paved]).toBeCloseTo(0.125, 12);
    expect(paving.inputs.fraction[TILE.road]).toBe(0.2);
    expect(paving.patches).toEqual([{ area: 0.125, before: 'paved', after: 'grass' }]);
  });

  it('less waste heat cuts the cell’s human-made heat over its sealed surfaces', () => {
    const { inputs, patches } = apply('waste_heat', { reduction: 0.3 });
    expect(inputs.qf).toBeCloseTo(17.5, 12);
    expect(patches.map((p) => p.before)).toEqual(['roof', 'road', 'paved']);
    expect(apply('waste_heat', { reduction: 0 }).patches).toEqual([]);
  });
});

describe('the three changes', () => {
  it('adds up the treated surfaces, the area and the city', () => {
    const totals = emptyTotals();
    addCell(totals, { dt: -1, treated: 0.5, weighted: -2 }, true);
    addCell(totals, { dt: 0, treated: 0, weighted: 0 }, true);
    addCell(totals, { dt: -0.5, treated: 0.25, weighted: -0.5 }, false);
    addCell(totals, { dt: Number.NaN, treated: 0, weighted: 0 }, true);
    const result = summarise(totals, 4, 20);
    expect(result.treated).toBeCloseTo(-2.5 / 0.75, 12);
    expect(result.area).toBeCloseTo(-0.5, 12);
    // Only the area's cells inside the city count for it: −1 over its 20 cells.
    expect(result.city).toBeCloseTo(-0.05, 12);
    expect(result.treatedShare).toBeCloseTo(0.25, 12);
    expect(result.cityShare).toBeCloseTo(0.1, 12);
    expect(result).toMatchObject({ solved: 3, cells: 4 });
  });

  it('says nothing was treated when nothing was', () => {
    const totals = emptyTotals();
    addCell(totals, { dt: 0, treated: 0, weighted: 0 }, true);
    expect(summarise(totals, 1, 10).treated).toBeNull();
    expect(summarise(emptyTotals(), 0, 10).area).toBeNaN();
  });
});

describe('the slider', () => {
  it('starts at the physics.json value, inside its ends', () => {
    expect(dialDefault('cool_roofs', { albedo: 0.55 }, 0.2)).toBe(0.55);
    expect(dialDefault('trees', undefined, 0)).toBe(0.1);
    expect(dialDefault('cool_roofs', { albedo: 0.95 }, 0.2)).toBe(MEASURE_DIALS.cool_roofs.to);
    expect(dialDefault('cool_roofs', { albedo: 0.1 }, 0.2)).toBe(0.2);
  });

  it('changes only its own setting', () => {
    expect(withDial('trees', { share: 0.1, source: ['paved'], irrigated: true }, 0.2)).toEqual({ share: 0.2, source: ['paved'], irrigated: true });
    expect(withDial('waste_heat', undefined, 0.5)).toEqual({ reduction: 0.5 });
  });
});
