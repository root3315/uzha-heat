import { describe, expect, it } from 'vitest';
import type { CityDetail, LonLat } from '../data/contract';
import { areaCells, areaProblem, areaStats, distanceToRing, edgeWouldCross, MIN_AREA_CELLS, pointInRing, referenceCells, referenceChecks, ringArea, segmentsIntersect, selfIntersects } from './drawnArea';
import { readSharedArea, withArea } from './shareLink';

const square = (x0: number, y0: number, size: number): LonLat[] => [
  [x0, y0],
  [x0 + size, y0],
  [x0 + size, y0 + size],
  [x0, y0 + size],
];

describe('segments and crossings', () => {
  it('finds crossing and touching segments, not parallel or apart ones', () => {
    expect(segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [2, 0], [1, 0], [1, 3])).toBe(true);
    expect(segmentsIntersect([0, 0], [2, 0], [0, 1], [2, 1])).toBe(false);
    expect(segmentsIntersect([0, 0], [1, 0], [2, 0], [3, 0])).toBe(false);
  });

  it('tells a bow tie from a square', () => {
    expect(selfIntersects(square(0, 0, 10))).toBe(false);
    expect(selfIntersects([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(true);
  });

  it('does not count neighbouring edges sharing a corner as a crossing', () => {
    expect(selfIntersects([[0, 0], [10, 0], [5, 8]])).toBe(false);
  });

  it('refuses a new edge that would cross the drawn ones', () => {
    const open: LonLat[] = [[0, 0], [10, 0], [10, 10]];
    expect(edgeWouldCross(open, [5, -5])).toBe(true);
    expect(edgeWouldCross(open, [0, 10])).toBe(false);
    expect(edgeWouldCross([[0, 0]], [5, 5])).toBe(false);
  });
});

describe('areaProblem', () => {
  it('needs three corners, no crossing and at least a cell of ground', () => {
    expect(areaProblem([[0, 0], [1000, 0]], 200)).toBe('few');
    expect(areaProblem([[0, 0], [1000, 1000], [1000, 0], [0, 1000]], 200)).toBe('crossing');
    expect(areaProblem(square(0, 0, 100), 200)).toBe('small');
    expect(areaProblem(square(0, 0, 1000), 200)).toBeNull();
  });
});

describe('geometry', () => {
  it('measures a ring by the shoelace, either way round', () => {
    expect(ringArea(square(0, 0, 1000))).toBe(1e6);
    expect(ringArea([...square(0, 0, 1000)].reverse())).toBe(1e6);
  });

  it('places points inside a concave ring correctly', () => {
    const u: LonLat[] = [[0, 0], [30, 0], [30, 30], [20, 30], [20, 10], [10, 10], [10, 30], [0, 30]];
    expect(pointInRing([5, 20], u)).toBe(true);
    expect(pointInRing([15, 20], u)).toBe(false);
    expect(pointInRing([15, 5], u)).toBe(true);
    expect(pointInRing([40, 5], u)).toBe(false);
  });

  it('measures the distance to the nearest edge', () => {
    expect(distanceToRing([5, 5], square(0, 0, 10))).toBe(5);
    expect(distanceToRing([13, 14], square(0, 0, 10))).toBe(5);
  });
});

/** A 200 m grid in plain metres, 0–6000 m each way, with the temperature and factors set per cell. */
function gridDetail(at: (x: number, y: number) => { lst: number; ndvi: number; shap: number }): CityDetail {
  const lon: number[] = [];
  const lat: number[] = [];
  for (let x = 100; x < 6000; x += 200) {
    for (let y = 100; y < 6000; y += 200) {
      lon.push(x);
      lat.push(y);
    }
  }
  const cells = lon.map((x, i) => at(x, lat[i] ?? 0));
  return {
    grid: { cellSizeM: 200, halfSizeDeg: [0, 0], count: lon.length },
    features: [
      { key: 'ndvi', label: 'NDVI', unit: '' },
      { key: 'built', label: 'Built', unit: '%' },
    ],
    cells: {
      lon,
      lat,
      lst: cells.map((c) => c.lst),
      values: { ndvi: cells.map((c) => c.ndvi), built: cells.map(() => 30) },
      shap: { ndvi: cells.map((c) => c.shap), built: cells.map(() => 0.1) },
    },
  } as unknown as CityDetail;
}

const metres = (point: LonLat): [number, number] => [point[0], point[1]];
const inSquare = (x: number, y: number, x0: number, size: number) => x > x0 && x < x0 + size && y > x0 && y < x0 + size;

describe('areaCells', () => {
  it('splits the cells into inside, the 0.5–2 km ring, and the rest', () => {
    const centres: [number, number][] = [
      [500, 500],
      [1000 + 300, 500],
      [1000 + 1500, 500],
      [1000 + 2500, 500],
    ];
    const { inside, ring } = areaCells(centres, square(0, 0, 1000));
    expect(inside).toEqual([0]);
    expect(ring).toEqual([2]);
  });
});

describe('areaStats', () => {
  // A hot, bare 2 km square in the middle of a cooler, greener town.
  const detail = gridDetail((x, y) =>
    inSquare(x, y, 2000, 2000) ? { lst: 48, ndvi: 0.1, shap: 1.5 } : { lst: 44, ndvi: 0.4, shap: -0.5 },
  );
  const everything = detail.cells.lst.map(() => true);
  const area = square(2000, 2000, 2000);

  it('counts the cells, the coverage and the temperature inside', () => {
    const stats = areaStats(detail, area, metres, everything);
    expect(stats.areaKm2).toBeCloseTo(4);
    expect(stats.cells).toBe(100);
    expect(stats.valid).toBe(100);
    expect(stats.coverage).toBe(1);
    expect(stats.mean).toBe(48);
    expect(stats.median).toBe(48);
    expect(stats.weak).toBe(false);
  });

  it('measures the heat island against the ring around the area', () => {
    const { island } = areaStats(detail, area, metres, everything);
    expect(island.value).toBeCloseTo(4);
    expect(island.reference).toBe(44);
    expect(island.referenceCells).toBeGreaterThan(MIN_AREA_CELLS);
    expect(island.source).toBe('ring');
    expect(island.stat).toBe('median');
  });

  it('applies the mean to both sides alike when asked', () => {
    // One very hot cell inside the area moves the mean, not the median.
    const spiked = gridDetail((x, y) => ({ lst: x === 3100 && y === 3100 ? 148 : inSquare(x, y, 2000, 2000) ? 48 : 44, ndvi: 0.3, shap: 0 }));
    const median = areaStats(spiked, area, metres, everything);
    const mean = areaStats(spiked, area, metres, everything, { stat: 'mean' });
    expect(median.island.value).toBeCloseTo(4);
    expect(mean.island.stat).toBe('mean');
    expect(mean.island.value).toBeCloseTo(48 + 100 / 100 - 44);
  });

  it('measures against a drawn reference instead of the ring', () => {
    // The reference: the cooler 1 km strip at the west edge, 5 by 30 cells.
    const strip = [[0, 0], [1000, 0], [1000, 6000], [0, 6000]] as LonLat[];
    const { island } = areaStats(detail, area, metres, everything, { reference: strip });
    expect(island.source).toBe('drawn');
    expect(island.referenceCells).toBe(150);
    expect(island.value).toBeCloseTo(4);
  });

  it('states nothing against a drawn reference of fewer than ten cells', () => {
    const tiny = square(4500, 4500, 400);
    const { island } = areaStats(detail, area, metres, everything, { reference: tiny });
    expect(island.referenceCells).toBe(4);
    expect(island.value).toBeNull();
  });

  it('compares the factors with the city and lists the causes, largest first', () => {
    const stats = areaStats(detail, area, metres, everything);
    const ndvi = stats.factors.find((f) => f.key === 'ndvi');
    expect(ndvi?.inside).toBeCloseTo(0.1);
    expect(ndvi?.city).toBeCloseTo((0.1 * 100 + 0.4 * 800) / 900);
    expect(stats.factors.map((f) => f.key)).toEqual(['ndvi', 'built']);
    expect(stats.causes.map((c) => c.key)).toEqual(['ndvi', 'built']);
    expect(stats.causes[0]?.value).toBeCloseTo(1.5);
  });

  it('leaves out cells without a temperature and lowers the coverage', () => {
    const cloudy = gridDetail((x, y) => ({ lst: inSquare(x, y, 2000, 2000) && x < 3000 ? Number.NaN : 45, ndvi: 0.3, shap: 0 }));
    const stats = areaStats(cloudy, area, metres, everything);
    expect(stats.cells).toBe(100);
    expect(stats.valid).toBe(50);
    expect(stats.coverage).toBeCloseTo(0.5);
  });

  it('states no heat island when a side has too few cells', () => {
    const small = square(2900, 2900, 400);
    const stats = areaStats(detail, small, metres, everything);
    expect(stats.valid).toBe(4);
    expect(stats.weak).toBe(true);
    expect(stats.island.value).toBeNull();
  });
});

describe('referenceCells', () => {
  const centres: [number, number][] = [
    [500, 500],
    [1500, 500],
    [2500, 500],
  ];
  const cells = areaCells(centres, square(0, 0, 1000));

  it('uses the ring when no reference is drawn', () => {
    expect(referenceCells(centres, cells, null)).toEqual({ source: 'ring', cells: cells.ring });
  });

  it('takes the cells inside a drawn reference, never those of the area', () => {
    expect(referenceCells(centres, cells, square(0, 0, 3000))).toEqual({ source: 'drawn', cells: [1, 2] });
  });
});

describe('referenceChecks', () => {
  const values = { elevation: [450, 452, 600, 610, 620], built: [60, 70, 10, 80, 90] };

  it('flags a reference more than 100 m higher or lower than the area', () => {
    const checks = referenceChecks(values, [0, 1], [2, 3, 4]);
    expect(checks.heightGap).toBeCloseTo(610 - 451);
    expect(checks.heightWarning).toBe(true);
    expect(referenceChecks(values, [2], [3, 4]).heightWarning).toBe(false);
  });

  it('flags a reference that is mostly built up', () => {
    expect(referenceChecks(values, [0], [3, 4]).builtWarning).toBe(true);
    expect(referenceChecks(values, [0], [2]).builtWarning).toBe(false);
  });

  it('says nothing without the columns', () => {
    expect(referenceChecks({}, [0], [1])).toEqual({ heightGap: null, builtUp: null, heightWarning: false, builtWarning: false });
  });
});

describe('the area in a link', () => {
  it('round-trips the corners and keeps the rest of the query', () => {
    const query = withArea('?place=69.2,41.3&lang=ru', [[69.24012, 41.29871], [69.25, 41.3], [69.245, 41.31]]);
    expect(query).toBe('?place=69.2,41.3&lang=ru&area=69.2401,41.2987_69.2500,41.3000_69.2450,41.3100');
    expect(readSharedArea(query)).toEqual([[69.2401, 41.2987], [69.25, 41.3], [69.245, 41.31]]);
    expect(withArea(query, null)).toBe('?place=69.2,41.3&lang=ru');
  });

  it('ignores a malformed area', () => {
    expect(readSharedArea('?area=1,2_3,4')).toBeNull();
    expect(readSharedArea('?area=1,2_3,x_5,6')).toBeNull();
    expect(readSharedArea('?area=500,2_3,4_5,6')).toBeNull();
    expect(readSharedArea('')).toBeNull();
  });
});
