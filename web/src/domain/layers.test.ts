import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CityDetail } from '../data/contract';
import { parseNight } from '../data/night';
import { DataContractError, parseCityDetail } from '../data/parse';
import { buildCellGrid } from './grid';
import { CLASS_COUNT } from './isotherms';
import {
  cellContours,
  divergingLevels,
  drawableLayers,
  fluxLevels,
  layerMenu,
  layerScale,
  layerValueAt,
  legendClasses,
  lonLatToSinusoidal,
  nightAt,
  nightLevels,
  nightPixels,
  reasonGroup,
  niceStep,
  sinusoidalToLonLat,
  stepDigits,
  surfacePixels,
  topDrawing,
} from './layers';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const R = 6371007.181;
const PIXEL = 926.625433;
const X0 = 5748784.185;
const Y0 = 4614594.658;

/** A 3 × 2 night grid near Tashkent, its third pixel without data. */
function nightJson(overrides: Record<string, unknown> = {}) {
  return {
    format: 'uzha-night-1',
    product: 'MYD11A2',
    band: 'LST_Night_1km',
    overpassLocal: '~01:30',
    period: 'июнь–август 2023–2025',
    composites: 25,
    minComposites: 5,
    grid: { projection: 'sinusoidal', radiusM: R, x0: X0, y0: Y0, pixelM: PIXEL, nx: 3, ny: 2 },
    bounds: [69.0, 41.4, 69.1, 41.5],
    stats: { min: 17, median: 18.5, max: 22 },
    values: [17, 18, null, 19, 20.5, 22],
    ...overrides,
  };
}

/** The lon/lat of a point of the test grid, given in pixels from its top-left corner. */
const at = (col: number, row: number) => sinusoidalToLonLat(parseNight(nightJson()), X0 + col * PIXEL, Y0 - row * PIXEL) as [number, number];

const withEnergy = { cells: { energy: { h: [] } } } as unknown as CityDetail;
const withoutEnergy = { cells: {} } as unknown as CityDetail;

const menuOf = (detail: CityDetail, night: ReturnType<typeof parseNight> | null, physics: 'checking' | 'published' | 'unpublished') =>
  layerMenu(detail, night, physics).map((group) => [group.group, group.items.map((item) => (item.blocked ? `${item.layer}!` : item.layer))]);

describe('layerMenu', () => {
  const night = parseNight(nightJson());

  it('offers the physics layers by group where the physics is published, instead of the older energy split', () => {
    expect(menuOf(withEnergy, night, 'published')).toEqual([
      ['observed', ['lst', 'night']],
      ['model', ['tModel', 'gap', 'rn', 'kStar', 'lStar', 'sensible', 'latent', 'storage', 'qf']],
      ['form', ['svf', 'hw', 'albedo']],
    ]);
  });

  it('keeps the older split where the physics is not published, and greys out the rest with the reason', () => {
    expect(menuOf(withEnergy, null, 'unpublished')).toEqual([
      ['observed', ['lst']],
      ['model', ['tModel!', 'gap!', 'rn!', 'kStar!', 'lStar!', 'qf!', 'h', 'le', 'g']],
      ['form', ['svf!', 'hw!', 'albedo!']],
    ]);
    expect(layerMenu(withEnergy, null, 'unpublished')[1]?.items[0]).toEqual({ layer: 'tModel', blocked: 'noPhysics' });
    expect(menuOf(withoutEnergy, null, 'unpublished')[1]?.[1]).toEqual(['tModel!', 'gap!', 'rn!', 'kStar!', 'lStar!', 'sensible!', 'latent!', 'storage!', 'qf!']);
  });

  it('offers one Landsat pass after the night once the city has its passes file', () => {
    expect(layerMenu(withEnergy, night, 'checking', true)[0]?.items.map((item) => item.layer)).toEqual(['lst', 'night', 'pass']);
  });

  it('offers only the observed layers while it is not yet known whether the city has the physics', () => {
    expect(menuOf(withEnergy, night, 'checking')).toEqual([['observed', ['lst', 'night']]]);
  });

  it('lists the layers that can be drawn, in menu order', () => {
    expect(drawableLayers(layerMenu(withEnergy, null, 'unpublished'))).toEqual(['lst', 'h', 'le', 'g']);
  });

  it('says why layers are greyed out once, after the last group that has one', () => {
    expect(reasonGroup(layerMenu(withEnergy, null, 'unpublished'))).toBe(2);
    expect(reasonGroup(layerMenu(withEnergy, night, 'published'))).toBe(-1);
  });
});

describe('niceStep', () => {
  it('rounds up to a round step', () => {
    expect(niceStep(54)).toBe(60);
    expect(niceStep(50)).toBe(50);
    expect(niceStep(21)).toBe(25);
    expect(niceStep(4.2)).toBe(5);
    expect(niceStep(0.13)).toBeCloseTo(0.2);
    expect(niceStep(81)).toBe(100);
  });

  it('falls back to 1 when there is nothing to span', () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(Number.NaN)).toBe(1);
  });
});

describe('fluxLevels', () => {
  it('lays six round thresholds across the middle 90% of the cells', () => {
    const values = Array.from({ length: 101 }, (_, i) => i * 3); // 0…300 W/m², 5% tails at 15 and 285
    const levels = fluxLevels(values);
    expect(levels.thresholds).toEqual([0, 60, 120, 180, 240, 300]);
    expect(levels.major).toEqual([0, 120, 240]);
    expect(levels.neutral).toBe(3); // the median, 150, is in 120–180
  });

  it('keeps a few extreme cells from stretching the scale', () => {
    const values = [...Array.from({ length: 100 }, (_, i) => 100 + (i % 10)), 900, -400];
    const { thresholds } = fluxLevels(values);
    expect(thresholds[0]).toBeGreaterThanOrEqual(90);
    expect(thresholds[thresholds.length - 1]).toBeLessThanOrEqual(120);
  });

  it('survives a city where every cell gives the same', () => {
    const { thresholds } = fluxLevels([50, 50, 50]);
    expect(thresholds).toHaveLength(CLASS_COUNT - 1);
    expect(thresholds.every(Number.isFinite)).toBe(true);
  });
});

describe('stepDigits', () => {
  it('gives the decimals a step needs', () => {
    expect(stepDigits(50)).toBe(0);
    expect(stepDigits(2.5)).toBe(1);
    expect(stepDigits(0.02)).toBe(2);
    expect(stepDigits(0.025)).toBe(3);
  });
});

describe('divergingLevels', () => {
  it('centres the scale on 0 with round steps reaching the far cells', () => {
    const values = Array.from({ length: 101 }, (_, i) => (i - 50) / 10); // −5 … 5 K, 5% tails at ±4.5
    expect(divergingLevels(values).thresholds).toEqual([-4, -2, 2, 4]);
    expect(divergingLevels(values).neutral).toBe(2);
  });

  it('stays centred when the model misses one way', () => {
    const { thresholds } = divergingLevels(Array.from({ length: 101 }, (_, i) => i / 20)); // 0 … 5 K
    expect(thresholds[1]).toBe(-(thresholds[2] ?? 0));
  });
});

describe('layerScale and legendClasses', () => {
  const values = Array.from({ length: 101 }, (_, i) => i * 3);

  it('lists the classes low to high with open ends', () => {
    const classes = legendClasses(layerScale('rn', values));
    expect(classes).toHaveLength(CLASS_COUNT);
    expect(classes[0]).toEqual({ colour: 0, from: null, to: 0 });
    expect(classes[3]).toEqual({ colour: 3, from: 120, to: 180 });
    expect(classes[6]).toEqual({ colour: 6, from: 300, to: null });
  });

  it('turns the colours round where more of it cools: evaporation, open sky, bright surfaces', () => {
    for (const layer of ['le', 'latent', 'svf', 'albedo'] as const) {
      expect(legendClasses(layerScale(layer, values)).map((c) => c.colour)).toEqual([6, 5, 4, 3, 2, 1, 0]);
    }
    expect(legendClasses(layerScale('g', values)).map((c) => c.colour)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('draws observed minus model on the diverging palette, the quiet ground colour around 0', () => {
    const scale = layerScale('gap', [-3, -1, 0, 1, 3]);
    expect(legendClasses(scale).map((c) => c.colour)).toEqual([0, 1, 2, 3, 5]);
    expect(scale.thresholds[1]).toBeLessThan(0);
    expect(scale.thresholds[2]).toBeGreaterThan(0);
  });

  it('writes small values with the decimals they need, on exact round thresholds', () => {
    const scale = layerScale('albedo', Array.from({ length: 101 }, (_, i) => 0.1 + i * 0.002));
    expect(scale.digits).toBe(2);
    for (const t of scale.thresholds) expect(t).toBe(Number(t.toFixed(2)));
  });
});

describe('parseNight', () => {
  it('reads the grid, null pixels as NaN', () => {
    const night = parseNight(nightJson());
    expect(night).toMatchObject({ nx: 3, ny: 2, x0: X0, y0: Y0, pixelM: PIXEL, radiusM: R, overpassLocal: '~01:30', median: 18.5 });
    expect(Array.from(night.values.slice(0, 2))).toEqual([17, 18]);
    expect(Number.isNaN(night.values[2])).toBe(true);
  });

  it('works out the median when the file gives none', () => {
    expect(parseNight(nightJson({ stats: undefined })).median).toBe(19);
  });

  it('refuses a file of another format or with the wrong number of values', () => {
    expect(() => parseNight(nightJson({ format: 'other' }))).toThrow(DataContractError);
    expect(() => parseNight(nightJson({ values: [1, 2, 3] }))).toThrow(DataContractError);
    expect(() => parseNight(nightJson({ grid: { ...nightJson().grid, pixelM: 0 } }))).toThrow(DataContractError);
    expect(() => parseNight(null)).toThrow(DataContractError);
  });
});

describe('the night grid on the map', () => {
  const night = parseNight(nightJson());

  it('converts between lon/lat and the sinusoidal grid both ways', () => {
    const [lon, lat] = sinusoidalToLonLat(night, X0, Y0) as [number, number];
    expect(lat).toBeCloseTo(41.5, 3);
    expect(lon).toBeGreaterThan(69);
    const [x, y] = lonLatToSinusoidal(night, lon, lat);
    expect(x).toBeCloseTo(X0, 3);
    expect(y).toBeCloseTo(Y0, 3);
  });

  it('reads the pixel under a point, NaN where there is none', () => {
    expect(nightAt(night, ...at(1.5, 0.5))).toBe(18);
    expect(nightAt(night, ...at(0.5, 1.5))).toBe(19);
    expect(Number.isNaN(nightAt(night, ...at(2.5, 0.5)))).toBe(true); // no data
    expect(Number.isNaN(nightAt(night, ...at(-0.5, 0.5)))).toBe(true); // off the grid
    expect(Number.isNaN(nightAt(night, ...at(1.5, 2.5)))).toBe(true);
  });

  it('draws one exact quadrilateral per pixel with a value, never smoothed', () => {
    const { pixels, scale } = nightPixels(night);
    expect(scale).toEqual(nightLevels(night));
    expect(scale.thresholds).toEqual([17, 18, 19, 20, 21, 22]); // 1° steps, the median in the quiet class 2
    expect(pixels.features).toHaveLength(5);
    const first = pixels.features[0];
    expect(first?.properties).toEqual({ k: 1, c: 1, t: 17 });
    const ring = first?.geometry.coordinates[0] ?? [];
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(at(0, 0));
    expect(ring[2]).toEqual(at(1, 1));
    expect(pixels.features.map((f) => f.properties.t)).toEqual([17, 18, 19, 20.5, 22]);
  });
});

describe('the published files', () => {
  it('every night file parses, and its pixels cover the city centre', () => {
    for (const id of ['tashkent', 'samarkand', 'bukhara']) {
      const night = parseNight(read(`../../public/data/night-${id}.json`));
      const finite = Array.from(night.values).filter((v) => !Number.isNaN(v));
      expect(finite.length).toBeGreaterThan(500);
      expect(night.median).toBeGreaterThan(10);
      expect(night.median).toBeLessThan(30);
      const city = (read('../../public/data/cities.json') as { id: string; center: [number, number] }[]).find((c) => c.id === id);
      expect(Number.isFinite(nightAt(night, ...(city?.center ?? [0, 0])))).toBe(true);
    }
  });

  it('a flux of a real city contours into the stacked bands, coloured by its own scale', () => {
    const detail = parseCityDetail(read('../../public/data/bukhara.json'));
    const grid = buildCellGrid(detail.cells.lon, detail.cells.lat, detail.grid.cellSizeM);
    const le = detail.cells.energy?.le ?? [];
    const overlay = cellContours(grid, le, 'le');
    expect(overlay.bands.features.map((f) => f.properties)).toEqual(Array.from({ length: CLASS_COUNT }, (_, k) => ({ k, c: CLASS_COUNT - 1 - k })));
    expect(overlay.scale).toEqual(layerScale('le', le));
    expect(overlay.lines.features.length).toBeGreaterThan(0);
    expect(overlay.gaps.features.length).toBeGreaterThan(0);
    expect(layerValueAt(detail, null, 'le', 0)).toBe(le[0]);
    expect(Number.isNaN(layerValueAt({ cells: {} } as unknown as CityDetail, null, 'h', 0))).toBe(true);
    expect(Number.isNaN(layerValueAt(detail, null, 'tModel', 0))).toBe(true);
  });
});

describe('surfacePixels', () => {
  const detail = {
    grid: { cellSizeM: 200, halfSizeDeg: [0.001, 0.0005], count: 3 },
    cells: { lon: [69, 69.002, 69.004], lat: [41, 41, 41], lst: [40, Number.NaN, 47] },
  } as unknown as CityDetail;
  const levels = { thresholds: [41, 43, 45, 47, 49, 51], neutral: 2, major: [43, 47, 51] };

  it('draws each cell with a temperature as its own square, in its class, and skips the empty ones', () => {
    const { pixels, layer } = surfacePixels(detail, levels);
    expect(layer).toBe('lst');
    expect(pixels.features).toHaveLength(2);
    expect(pixels.features.map((f) => f.properties)).toEqual([
      { k: 0, c: 0, t: 40 },
      { k: 4, c: 4, t: 47 },
    ]);
    const ring = pixels.features[0]?.geometry.coordinates[0] ?? [];
    expect(ring[0]?.[0]).toBeCloseTo(68.999);
    expect(ring[0]?.[1]).toBeCloseTo(40.9995);
    expect(ring[2]?.[0]).toBeCloseTo(69.001);
    expect(ring[2]?.[1]).toBeCloseTo(41.0005);
  });
});

describe('topDrawing', () => {
  it('fills an ink layer over anything', () => {
    expect(topDrawing('lst', 'kStar', false)).toBe('fill');
    expect(topDrawing('kStar', 'svf', true)).toBe('fill');
  });

  it('draws a temperature over a temperature, or over the land cover, as lines only', () => {
    expect(topDrawing('lst', 'night', false)).toBe('lines');
    expect(topDrawing('tModel', 'gap', false)).toBe('lines');
    expect(topDrawing('kStar', 'lst', true)).toBe('lines');
  });

  it('fills a temperature over an ink layer', () => {
    expect(topDrawing('kStar', 'lst', false)).toBe('fill');
  });
});
