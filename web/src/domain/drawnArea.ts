import type { CityDetail, LonLat } from '../data/contract';
import { centreOf, quantile, type IslandStat } from './stats';
import type { Metres } from './utm';

/** A drawn area: its corners in order, the ring left open (the last corner is not the first repeated). */
export type AreaShape = readonly LonLat[];

/** The ring around a drawn area that its heat island is measured against: from 0.5 to 2 km off its edge. */
export const RING_M = { from: 500, to: 2000 } as const;
/** Fewer valid cells than this on either side, and a median says too little to be stated. */
export const MIN_AREA_CELLS = 10;
/** The factors compared inside the area and over the city, when the data has them. */
export const AREA_FACTORS = ['ndvi', 'tree', 'built', 'albedo'] as const;
/** Most corners kept: enough for any neighbourhood, short enough for a link. */
export const MAX_CORNERS = 40;

type Point = readonly [number, number];

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

const onSegment = (p: Point, a: Point, b: Point) =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);

/** Whether segments ab and cd share a point, touching included. */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return (d1 === 0 && onSegment(a, c, d)) || (d2 === 0 && onSegment(b, c, d)) || (d3 === 0 && onSegment(c, a, b)) || (d4 === 0 && onSegment(d, a, b));
}

/** The edges of a ring, the closing one last. */
function edges(ring: readonly Point[]): [Point, Point][] {
  return ring.map((p, i) => [p, ring[(i + 1) % ring.length] as Point]);
}

/** Whether a closed ring crosses itself: two edges that are not neighbours meet. */
export function selfIntersects(ring: readonly Point[]): boolean {
  const all = edges(ring);
  const n = all.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // the first and the closing edge share the first corner
      const [a, b] = all[i] as [Point, Point];
      const [c, d] = all[j] as [Point, Point];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

/** Whether the next corner's edge, from the last corner, would cross an edge already drawn. */
export function edgeWouldCross(open: readonly Point[], next: Point): boolean {
  const last = open[open.length - 1];
  if (!last) return false;
  // Every drawn edge except the one ending at the last corner, which the new edge only touches there.
  for (let i = 0; i + 2 < open.length; i++) {
    if (segmentsIntersect(open[i] as Point, open[i + 1] as Point, last, next)) return true;
  }
  return false;
}

/** Area of a ring in the units of its coordinates squared (shoelace). */
export function ringArea(ring: readonly Point[]): number {
  let twice = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length] as Point;
    twice += p[0] * q[1] - q[0] * p[1];
  });
  return Math.abs(twice) / 2;
}

export function pointInRing([x, y]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as Point;
    const [xj, yj] = ring[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Shortest distance from a point to the edge of a ring. */
export function distanceToRing(point: Point, ring: readonly Point[]): number {
  let best = Infinity;
  for (const [a, b] of edges(ring)) best = Math.min(best, distanceToSegment(point, a, b));
  return best;
}

export type AreaProblem = 'few' | 'crossing' | 'small';

/**
 * Why a drawn ring cannot be an area, or null when it can: at least three corners, no edge crossing another, and at
 * least one cell's worth of ground (coordinates in metres).
 */
export function areaProblem(ring: readonly Point[], cellSizeM: number): AreaProblem | null {
  if (ring.length < 3) return 'few';
  if (selfIntersects(ring)) return 'crossing';
  if (ringArea(ring) < cellSizeM * cellSizeM) return 'small';
  return null;
}

export interface AreaCells {
  /** Cells whose centre is inside the area. */
  inside: number[];
  /** Cells outside it, 0.5–2 km from its edge. */
  ring: number[];
}

/** Which cells lie inside the area and which in its ring, by their centres, in metres. */
export function areaCells(centres: readonly Point[], ring: readonly Point[]): AreaCells {
  const inside: number[] = [];
  const around: number[] = [];
  centres.forEach((c, i) => {
    if (pointInRing(c, ring)) inside.push(i);
    else {
      const d = distanceToRing(c, ring);
      if (d >= RING_M.from && d <= RING_M.to) around.push(i);
    }
  });
  return { inside, ring: around };
}

/** Which cells the area's heat island is measured against: the ring around it, or an area the reader drew. */
export type ReferenceSource = 'ring' | 'drawn';

/** The reference's median height may differ from the area's by this much before the comparison is flagged, m. */
export const MAX_HEIGHT_GAP_M = 100;
/** A reference whose median cell is built up past this share, %, is mostly city, not countryside. */
export const BUILT_UP_REFERENCE = 50;

/** The reference cells: the ring by default; with a drawn reference, the cells inside it that are not in the area. */
export function referenceCells(centres: readonly Point[], area: AreaCells, reference: readonly Point[] | null): { source: ReferenceSource; cells: number[] } {
  if (!reference) return { source: 'ring', cells: area.ring };
  const inArea = new Set(area.inside);
  const cells = centres.flatMap((c, i) => (!inArea.has(i) && pointInRing(c, reference) ? [i] : []));
  return { source: 'drawn', cells };
}

export interface ReferenceChecks {
  /** Median height of the reference minus that of the area, m; null without heights. */
  heightGap: number | null;
  /** Median built-up share of the reference cells, %; null without the built-up column. */
  builtUp: number | null;
  /** The heights differ by more than MAX_HEIGHT_GAP_M. */
  heightWarning: boolean;
  /** The reference is mostly built up. */
  builtWarning: boolean;
}

const medianOf = (column: readonly number[] | undefined, cells: readonly number[]): number | null => {
  const finite = column ? cells.flatMap((i) => (Number.isFinite(column[i]) ? [column[i] as number] : [])) : [];
  return finite.length ? quantile(finite, 0.5) : null;
};

/** What could make a reference a poor one (app-spec 5): another height than the area, or city rather than countryside. */
export function referenceChecks(values: Readonly<Record<string, readonly number[]>>, area: readonly number[], reference: readonly number[]): ReferenceChecks {
  const areaHeight = medianOf(values.elevation, area);
  const referenceHeight = medianOf(values.elevation, reference);
  const heightGap = areaHeight !== null && referenceHeight !== null ? referenceHeight - areaHeight : null;
  const builtUp = medianOf(values.built, reference);
  return {
    heightGap,
    builtUp,
    heightWarning: heightGap !== null && Math.abs(heightGap) > MAX_HEIGHT_GAP_M,
    builtWarning: builtUp !== null && builtUp > BUILT_UP_REFERENCE,
  };
}

export interface AreaIsland {
  /** The statistic inside minus the same statistic over the reference, °C; null when either side has too few valid cells. */
  value: number | null;
  /** The statistic over the reference cells, °C; null without any. */
  reference: number | null;
  /** Reference cells with a surface temperature. */
  referenceCells: number;
  source: ReferenceSource;
  stat: IslandStat;
  checks: ReferenceChecks;
}

export interface FactorComparison {
  key: string;
  inside: number;
  city: number;
}

export interface AreaStats {
  areaKm2: number;
  /** Cells with a centre inside the area, valid or not. */
  cells: number;
  /** Their indices. */
  insideCells: number[];
  /** Of those, cells with a surface temperature. */
  valid: number;
  /** Valid cells over the cells the area spans (its area over one cell's), at most 1. */
  coverage: number;
  /** °C over the valid cells; NaN without any. */
  mean: number;
  median: number;
  /** Too few valid cells for the temperature to say much. */
  weak: boolean;
  island: AreaIsland;
  factors: FactorComparison[];
  /** Mean model contribution of each factor over the area's valid cells, °C, largest first. */
  causes: { key: string; value: number }[];
}

const meanOf = (column: readonly number[] | undefined, cells: readonly number[]): number => {
  let sum = 0;
  let n = 0;
  for (const i of cells) {
    const v = column?.[i];
    if (v !== undefined && Number.isFinite(v)) {
      sum += v;
      n += 1;
    }
  }
  return n ? sum / n : Number.NaN;
};

export interface AreaOptions {
  /** How each side of the heat island is summed up; the median by default. */
  stat?: IslandStat;
  /** The reader's own reference area, in place of the ring; null or absent for the ring. */
  reference?: AreaShape | null;
}

/**
 * Everything the panel says about a drawn area. `toMetres` projects onto a plane in metres (the city's UTM zone);
 * `cityInside` marks the cells inside the city outline, the city the factors are compared with.
 */
export function areaStats(detail: CityDetail, shape: AreaShape, toMetres: (point: LonLat) => Metres, cityInside: readonly boolean[], options: AreaOptions = {}): AreaStats {
  const { lon, lat, lst, values, shap } = detail.cells;
  const stat = options.stat ?? 'median';
  const ring = shape.map(toMetres);
  const centres = lon.map((x, i) => toMetres([x, lat[i] ?? 0]));
  const cells = areaCells(centres, ring);
  const reference = referenceCells(centres, cells, options.reference?.map(toMetres) ?? null);
  const isValid = (i: number) => Number.isFinite(lst[i]);
  const valid = cells.inside.filter(isValid);
  const referenceValid = reference.cells.filter(isValid);
  const temps = valid.map((i) => lst[i] as number);
  const median = temps.length ? quantile(temps, 0.5) : Number.NaN;
  const centre = temps.length ? centreOf(temps, stat) : Number.NaN;
  const referenceCentre = referenceValid.length ? centreOf(referenceValid.map((i) => lst[i] as number), stat) : null;
  const enough = valid.length >= MIN_AREA_CELLS && referenceValid.length >= MIN_AREA_CELLS;
  const areaM2 = ringArea(ring);
  const spanned = Math.max(1, Math.round(areaM2 / (detail.grid.cellSizeM * detail.grid.cellSizeM)));
  const city = lst.flatMap((_, i) => (cityInside[i] ? [i] : []));
  const present = new Set(detail.features.map((f) => f.key));
  return {
    areaKm2: areaM2 / 1e6,
    cells: cells.inside.length,
    insideCells: cells.inside,
    valid: valid.length,
    coverage: Math.min(1, valid.length / spanned),
    mean: meanOf(lst, valid),
    median,
    weak: valid.length < MIN_AREA_CELLS,
    island: {
      value: enough && referenceCentre !== null ? centre - referenceCentre : null,
      reference: referenceCentre,
      referenceCells: referenceValid.length,
      source: reference.source,
      stat,
      checks: referenceChecks(values, valid, referenceValid),
    },
    factors: AREA_FACTORS.filter((key) => present.has(key) && values[key]).map((key) => ({
      key,
      inside: meanOf(values[key], valid),
      city: meanOf(values[key], city),
    })),
    causes: valid.length
      ? detail.features
          .map((f) => ({ key: f.key, value: meanOf(shap[f.key], valid) }))
          .filter((c) => Number.isFinite(c.value))
          .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      : [],
  };
}
