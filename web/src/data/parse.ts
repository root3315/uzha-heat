import type {
  BBox,
  CityDetail,
  CityFile,
  CitySummary,
  ColumnsByFeature,
  District,
  EnergyMethod,
  Facility,
  FacilityType,
  FeatureMeta,
  FluxKey,
  GlobalImportance,
  GridInfo,
  LonLat,
  LstStats,
  ModelInfo,
  Period,
  Population,
  SurfaceMaterial,
  TreeModel,
  Weather,
} from './contract';
import { CITY_FILES, FLUX_KEYS } from './contract';

export class DataContractError extends Error {
  constructor(message: string) {
    super(`Data does not match the contract: ${message}`);
    this.name = 'DataContractError';
  }
}

type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function requireObject(value: unknown, path: string): Json {
  if (!isObject(value)) throw new DataContractError(`${path} must be an object`);
  return value;
}

function requireArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new DataContractError(`${path} must be an array`);
  return value;
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new DataContractError(`${path} must be a string`);
  return value;
}

function requireNumber(value: unknown, path: string): number {
  if (!isNumber(value)) throw new DataContractError(`${path} must be a number`);
  return value;
}

function requireNumberArray(value: unknown, path: string): number[] {
  const array = requireArray(value, path);
  if (array.every(isNumber)) return array;
  throw new DataContractError(`${path}[${array.findIndex((v) => !isNumber(v))}] must be a number`);
}

function requireNumberTuple(value: unknown, length: number, path: string): number[] {
  const numbers = requireNumberArray(value, path);
  if (numbers.length !== length) throw new DataContractError(`${path} must hold ${length} numbers`);
  return numbers;
}

function requireLonLat(value: unknown, path: string): LonLat {
  const [lon = 0, lat = 0] = requireNumberTuple(value, 2, path);
  return [lon, lat];
}

function requireBBox(value: unknown, path: string): BBox {
  const [w = 0, s = 0, e = 0, n = 0] = requireNumberTuple(value, 4, path);
  return [w, s, e, n];
}

function requireNumberRecord(value: unknown, path: string): Record<string, number> {
  const obj = requireObject(value, path);
  return Object.fromEntries(Object.entries(obj).map(([key, v]) => [key, requireNumber(v, `${path}.${key}`)]));
}

function requireColumns(value: unknown, keys: string[], length: number, path: string): ColumnsByFeature {
  const obj = requireObject(value, path);
  return Object.fromEntries(
    keys.map((key) => {
      const column = requireNumberArray(obj[key], `${path}.${key}`);
      if (column.length !== length) throw new DataContractError(`${path}.${key}: length ${column.length}, expected ${length}`);
      return [key, column];
    }),
  );
}

function parsePhoto(value: unknown, path: string): CitySummary['photo'] {
  if (value === undefined) return undefined;
  const photo = requireObject(value, path);
  return { url: requireString(photo.url, `${path}.url`), credit: requireString(photo.credit, `${path}.credit`) };
}

function parseFiles(value: unknown, path: string): CityFile[] | undefined {
  if (value === undefined) return undefined;
  const names = requireArray(value, path);
  return CITY_FILES.filter((file) => names.includes(file));
}

function requireNumbers<K extends string>(value: unknown, keys: readonly K[], path: string): Record<K, number> {
  const obj = requireObject(value, path);
  return Object.fromEntries(keys.map((key) => [key, requireNumber(obj[key], `${path}.${key}`)])) as Record<K, number>;
}

const SUMMER_KEYS = ['windMs', 'humidityPct', 'solarKwhM2', 'cloudPct', 'airMeanC', 'airMaxC'] as const;
const OVERPASS_KEYS = ['days', 'localHour', 'windMs', 'humidityPct', 'solarWm2', 'cloudPct', 'airC'] as const;

function parseWeather(value: unknown, path: string): Weather | undefined {
  if (value === undefined) return undefined;
  const weather = requireObject(value, path);
  return {
    source: requireString(weather.source, `${path}.source`),
    period: requireString(weather.period, `${path}.period`),
    point: requireLonLat(weather.point, `${path}.point`),
    summer: requireNumbers(weather.summer, SUMMER_KEYS, `${path}.summer`),
    overpass: weather.overpass === undefined ? undefined : requireNumbers(weather.overpass, OVERPASS_KEYS, `${path}.overpass`),
  };
}

function parseCitySummary(value: unknown, path: string): CitySummary {
  const city = requireObject(value, path);
  return {
    id: requireString(city.id, `${path}.id`),
    name: requireString(city.name, `${path}.name`),
    nameEn: requireString(city.nameEn, `${path}.nameEn`),
    country: requireString(city.country, `${path}.country`),
    center: requireLonLat(city.center, `${path}.center`),
    bbox: requireBBox(city.bbox, `${path}.bbox`),
    photo: parsePhoto(city.photo, `${path}.photo`),
    lstMean: requireNumber(city.lstMean, `${path}.lstMean`),
    r2: requireNumber(city.r2, `${path}.r2`),
    weather: parseWeather(city.weather, `${path}.weather`),
    files: parseFiles(city.files, `${path}.files`),
  };
}

function parseFeature(value: unknown, path: string): FeatureMeta {
  const feature = requireObject(value, path);
  return {
    key: requireString(feature.key, `${path}.key`),
    label: requireString(feature.label, `${path}.label`),
    unit: requireString(feature.unit, `${path}.unit`),
    description: requireString(feature.description, `${path}.description`),
  };
}

function parsePeriod(value: unknown): Period {
  const period = requireObject(value, 'period');
  const times = sceneTimes(period.sceneTimes);
  return {
    label: requireString(period.label, 'period.label'),
    lstScenes: requireNumber(period.lstScenes, 'period.lstScenes'),
    s2Scenes: requireNumber(period.s2Scenes, 'period.s2Scenes'),
    ...(times && { sceneTimes: times }),
  };
}

/** The scene times when they are a list of ISO strings; anything else is left out, the field being optional. */
function sceneTimes(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.length > 0 && value.every((t) => typeof t === 'string' && !Number.isNaN(Date.parse(t))) ? value : undefined;
}

function parseGrid(value: unknown): GridInfo {
  const grid = requireObject(value, 'grid');
  return {
    cellSizeM: requireNumber(grid.cellSizeM, 'grid.cellSizeM'),
    halfSizeDeg: requireLonLat(grid.halfSizeDeg, 'grid.halfSizeDeg'),
    count: requireNumber(grid.count, 'grid.count'),
  };
}

function parseModel(value: unknown): ModelInfo {
  const model = requireObject(value, 'model');
  return {
    type: requireString(model.type, 'model.type'),
    r2Cv: requireNumber(model.r2Cv, 'model.r2Cv'),
    maeCv: requireNumber(model.maeCv, 'model.maeCv'),
    cv: requireString(model.cv, 'model.cv'),
    baseValue: requireNumber(model.baseValue, 'model.baseValue'),
  };
}

function parseStats(value: unknown): LstStats {
  const stats = requireObject(value, 'stats');
  return {
    lstMean: requireNumber(stats.lstMean, 'stats.lstMean'),
    lstMin: requireNumber(stats.lstMin, 'stats.lstMin'),
    lstMax: requireNumber(stats.lstMax, 'stats.lstMax'),
    lstP10: requireNumber(stats.lstP10, 'stats.lstP10'),
    lstP90: requireNumber(stats.lstP90, 'stats.lstP90'),
  };
}

function parseImportance(value: unknown, path: string): GlobalImportance {
  const entry = requireObject(value, path);
  return {
    key: requireString(entry.key, `${path}.key`),
    meanAbsShap: requireNumber(entry.meanAbsShap, `${path}.meanAbsShap`),
    correlation: requireNumber(entry.correlation, `${path}.correlation`),
  };
}

function requireRings(value: unknown, path: string): LonLat[][] {
  return requireArray(value, path).map((ring, r) =>
    requireArray(ring, `${path}[${r}]`).map((point, p) => requireLonLat(point, `${path}[${r}][${p}]`)),
  );
}

function parseGeometry(value: unknown, path: string): District['geometry'] {
  const geometry = requireObject(value, path);
  const coordinatesPath = `${path}.coordinates`;
  if (geometry.type === 'Polygon') {
    return { type: 'Polygon', coordinates: requireRings(geometry.coordinates, coordinatesPath) };
  }
  if (geometry.type === 'MultiPolygon') {
    const polygons = requireArray(geometry.coordinates, coordinatesPath);
    return { type: 'MultiPolygon', coordinates: polygons.map((rings, i) => requireRings(rings, `${coordinatesPath}[${i}]`)) };
  }
  throw new DataContractError(`${path}.type must be Polygon or MultiPolygon`);
}

function parseDistrict(value: unknown, path: string): District {
  const district = requireObject(value, path);
  return {
    name: requireString(district.name, `${path}.name`),
    geometry: parseGeometry(district.geometry, `${path}.geometry`),
    lstMean: requireNumber(district.lstMean, `${path}.lstMean`),
    cellCount: requireNumber(district.cellCount, `${path}.cellCount`),
    shapMean: district.shapMean === undefined ? {} : requireNumberRecord(district.shapMean, `${path}.shapMean`),
  };
}

function parsePopulation(value: unknown): Population | null {
  if (value === undefined) return null;
  const population = requireObject(value, 'population');
  return {
    source: requireString(population.source, 'population.source'),
    year: requireNumber(population.year, 'population.year'),
    total: requireNumber(population.total, 'population.total'),
  };
}

const FACILITY_TYPES: readonly FacilityType[] = ['school', 'kindergarten', 'clinic', 'hospital'];

function parseFacility(value: unknown, path: string): Facility {
  const facility = requireObject(value, path);
  const type = requireString(facility.type, `${path}.type`);
  if (!FACILITY_TYPES.includes(type as FacilityType)) throw new DataContractError(`${path}.type: unknown type ${type}`);
  return {
    name: requireString(facility.name, `${path}.name`),
    type: type as FacilityType,
    lon: requireNumber(facility.lon, `${path}.lon`),
    lat: requireNumber(facility.lat, `${path}.lat`),
  };
}

function parsePop(value: unknown, length: number): number[] | undefined {
  if (value === undefined) return undefined;
  const pop = requireNumberArray(value, 'cells.pop');
  if (pop.length !== length) throw new DataContractError(`cells.pop: length ${pop.length}, expected ${length}`);
  return pop;
}

function parseSurface(value: unknown, path: string): SurfaceMaterial {
  const surface = requireObject(value, path);
  return {
    key: requireString(surface.key, `${path}.key`),
    label: requireString(surface.label, `${path}.label`),
    ...requireNumbers(surface, ['heatCapacity', 'conductivity', 'admittance'] as const, path),
  };
}

const ENERGY_KEYS = ['localHour', 'solarWm2', 'airC', 'humidityPct', 'longwaveDownWm2', 'hotAnchorC', 'coldAnchorC'] as const;

function parseEnergy(cellsEnergy: unknown, method: unknown, length: number): { columns?: Record<FluxKey, number[]>; method: EnergyMethod | null } {
  if (cellsEnergy === undefined && method === undefined) return { method: null };
  if (cellsEnergy === undefined || method === undefined) throw new DataContractError('cells.energy and energy must come together');
  const columns = requireColumns(cellsEnergy, [...FLUX_KEYS], length, 'cells.energy') as Record<FluxKey, number[]>;
  const meta = requireObject(method, 'energy');
  return {
    columns,
    method: {
      ...requireNumbers(meta, ENERGY_KEYS, 'energy'),
      mean: requireNumbers(meta.mean, FLUX_KEYS, 'energy.mean'),
      surfaces: requireArray(meta.surfaces, 'energy.surfaces').map((s, i) => parseSurface(s, `energy.surfaces[${i}]`)),
    },
  };
}

export function parseCities(raw: unknown): CitySummary[] {
  return requireArray(raw, 'cities').map((entry, i) => parseCitySummary(entry, `cities[${i}]`));
}

export function parseCityDetail(raw: unknown): CityDetail {
  const root = requireObject(raw, 'city');
  const features = requireArray(root.features, 'features').map((f, i) => parseFeature(f, `features[${i}]`));
  const keys = features.map((f) => f.key);
  const cellsRaw = requireObject(root.cells, 'cells');
  const lon = requireNumberArray(cellsRaw.lon, 'cells.lon');
  const lat = requireNumberArray(cellsRaw.lat, 'cells.lat');
  const lst = requireNumberArray(cellsRaw.lst, 'cells.lst');
  if (lat.length !== lon.length || lst.length !== lon.length) {
    throw new DataContractError('cells.lon, cells.lat and cells.lst differ in length');
  }
  const districts = root.districts === undefined ? [] : requireArray(root.districts, 'districts');
  const energy = parseEnergy(cellsRaw.energy, root.energy, lon.length);

  return {
    city: parseCitySummary(root.city, 'city'),
    period: parsePeriod(root.period),
    grid: parseGrid(root.grid),
    features,
    model: parseModel(root.model),
    stats: parseStats(root.stats),
    globalImportance: requireArray(root.globalImportance, 'globalImportance').map((g, i) =>
      parseImportance(g, `globalImportance[${i}]`),
    ),
    cells: {
      lon,
      lat,
      lst,
      values: requireColumns(cellsRaw.values, keys, lon.length, 'cells.values'),
      shap: requireColumns(cellsRaw.shap, keys, lon.length, 'cells.shap'),
      pop: parsePop(cellsRaw.pop, lon.length),
      energy: energy.columns,
    },
    districts: districts.map((d, i) => parseDistrict(d, `districts[${i}]`)),
    population: parsePopulation(root.population),
    facilities: root.facilities === undefined ? [] : requireArray(root.facilities, 'facilities').map((f, i) => parseFacility(f, `facilities[${i}]`)),
    energy: energy.method,
  };
}

const isIndexArray = (value: unknown): value is number[] => Array.isArray(value) && value.every(Number.isInteger);

/** `model-<id>.json`: every tree has its four arrays, of one length. */
export function parseTreeModel(raw: unknown): TreeModel {
  const root = requireObject(raw, 'model');
  if (!isNumber(root.baseScore)) throw new DataContractError('model.baseScore must be a number');
  const features = requireArray(root.features, 'model.features');
  requireArray(root.trees, 'model.trees').forEach((tree, i) => {
    const path = `model.trees[${i}]`;
    const t = requireObject(tree, path);
    if (!isIndexArray(t.feature) || !isIndexArray(t.left) || !isIndexArray(t.defaultLeft) || !Array.isArray(t.value) || !t.value.every(isNumber)) {
      throw new DataContractError(`${path}: no feature, value, left, defaultLeft arrays`);
    }
    const n = t.feature.length;
    if (!n || t.value.length !== n || t.left.length !== n || t.defaultLeft.length !== n) {
      throw new DataContractError(`${path}: arrays differ in length`);
    }
    if (t.feature.some((f) => f >= features.length)) throw new DataContractError(`${path}: feature outside model.features`);
    // Leaves have feature −1; a split's left child is left[i], its right child left[i] + 1. Both must lie after the
    // node and inside the tree, or a walk from the root could loop forever.
    const left = t.left as number[];
    const badChild = t.feature.some((f, node) => f >= 0 && !((left[node] ?? -1) > node && (left[node] ?? -1) + 1 < n));
    if (badChild) throw new DataContractError(`${path}: child node outside the tree or pointing back`);
  });
  return raw as TreeModel;
}
