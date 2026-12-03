/**
 * "Who is most exposed": the people and the schools, kindergartens, clinics and hospitals on the city's hottest
 * tenth, inside the city line. Where to plant asks where trees help most; this asks whom the heat reaches.
 */
import type { CityDetail, Facility, FacilityType, LonLat } from '../data/contract';
import { peopleInHeat, type PeopleInHeat } from './people';
import { geometryBounds, pointInGeometry } from './stats';

/** Facility kinds in the order they are listed: children first, then care. */
export const FACILITY_TYPES: readonly FacilityType[] = ['school', 'kindergarten', 'clinic', 'hospital'];

export interface DistrictExposure {
  /** The district's name as the data has it. */
  name: string;
  /** Residents of the district on cells of the hottest tenth. */
  people: number;
  /** Everyone living in the district inside the city line. */
  residents: number;
  /** The district's hot cell where the most people live: where the map opens the district. */
  point: LonLat;
}

export interface HotFacility {
  facility: Facility;
  /** Surface temperature of the cell under it, °C. */
  lst: number;
}

export interface FacilityCount {
  type: FacilityType;
  /** On cells of the hottest tenth. */
  hot: number;
  /** All of this kind inside the city line. */
  total: number;
}

export interface FacilityExposure {
  counts: FacilityCount[];
  /** Named facilities on the hottest cells, hottest first, one per name. */
  hottest: HotFacility[];
}

export interface Exposure {
  /** Null when the city has no population data. */
  people: PeopleInHeat | null;
  /** Districts with people on hot cells, most such people first; empty without districts or population. */
  districts: DistrictExposure[];
  facilities: FacilityExposure;
}

/** The cell under a point, −1 off the data. */
export type CellAt = (point: LonLat) => number;

const isHot = (detail: CityDetail, cell: number) => (detail.cells.lst[cell] ?? Number.NEGATIVE_INFINITY) >= detail.stats.lstP90;

/** Index of the district whose polygon holds the point, −1 for none; the bounding box rules most out cheaply. */
function districtFinder(detail: CityDetail): (point: LonLat) => number {
  const shapes = detail.districts.map((d) => ({ geometry: d.geometry, bounds: geometryBounds(d.geometry) }));
  return (point) =>
    shapes.findIndex(({ geometry, bounds: [w, s, e, n] }) => point[0] >= w && point[0] <= e && point[1] >= s && point[1] <= n && pointInGeometry(point, geometry));
}

/**
 * Districts ranked by how many of their residents live on cells of the hottest tenth, inside the city line.
 * A cell belongs to the district that holds its centre.
 */
export function districtsByExposure(detail: CityDetail, inside: readonly boolean[], count = 5): DistrictExposure[] {
  const { pop, lon, lat } = detail.cells;
  if (!pop || detail.districts.length === 0) return [];
  const districtOf = districtFinder(detail);
  const rows = detail.districts.map((d) => ({ name: d.name, people: 0, residents: 0, best: -1 }));
  pop.forEach((people, cell) => {
    if (!inside[cell] || !(people > 0)) return;
    const row = rows[districtOf([lon[cell] ?? 0, lat[cell] ?? 0])];
    if (!row) return;
    row.residents += people;
    if (!isHot(detail, cell)) return;
    row.people += people;
    if (row.best < 0 || people > (pop[row.best] ?? 0)) row.best = cell;
  });
  return rows
    .filter((row) => row.people > 0)
    .sort((a, b) => b.people - a.people)
    .slice(0, count)
    .map(({ name, people, residents, best }) => ({ name, people, residents, point: [lon[best] ?? 0, lat[best] ?? 0] }));
}

/** Facilities inside the city line counted by kind, on the hottest cells and in all, and the hottest named ones. */
export function facilitiesInHeat(detail: CityDetail, inside: readonly boolean[], cellAt: CellAt, count = 5): FacilityExposure {
  const counts = new Map(FACILITY_TYPES.map((type) => [type, { type, hot: 0, total: 0 }]));
  const hot: HotFacility[] = [];
  for (const facility of detail.facilities) {
    const cell = cellAt([facility.lon, facility.lat]);
    if (cell < 0 || !inside[cell]) continue;
    const row = counts.get(facility.type);
    if (!row) continue;
    row.total += 1;
    if (!isHot(detail, cell)) continue;
    row.hot += 1;
    hot.push({ facility, lst: detail.cells.lst[cell] ?? Number.NaN });
  }
  const seen = new Set<string>();
  const hottest = hot
    .filter(({ facility }) => facility.name)
    .sort((a, b) => b.lst - a.lst || a.facility.name.localeCompare(b.facility.name))
    // OpenStreetMap often maps one school twice, as a point and as its building: a name is listed once.
    .filter(({ facility }) => !seen.has(facility.name) && Boolean(seen.add(facility.name)))
    .slice(0, count);
  return { counts: [...counts.values()], hottest };
}

/** Everything the "who is most exposed" block shows. */
export function exposure(detail: CityDetail, inside: readonly boolean[], cellAt: CellAt, count = 5): Exposure {
  return {
    people: peopleInHeat(detail, inside),
    districts: districtsByExposure(detail, inside, count),
    facilities: facilitiesInHeat(detail, inside, cellAt, count),
  };
}
