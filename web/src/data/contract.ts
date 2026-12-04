// Types mirroring docs/data-contract.md. The app only reads these static files.

export type LonLat = [number, number];
export type BBox = [number, number, number, number];

/** Summer means at one ERA5 point near the city centre: m/s, %, kWh/m² a day, %, °C. */
export interface SummerWeather {
  windMs: number;
  humidityPct: number;
  solarKwhM2: number;
  cloudPct: number;
  airMeanC: number;
  /** Mean of the daily maxima. */
  airMaxC: number;
}

/** The same at the hours of the Landsat overpasses; solar radiation is the hourly mean, W/m². */
export interface OverpassWeather {
  days: number;
  localHour: number;
  windMs: number;
  humidityPct: number;
  solarWm2: number;
  cloudPct: number;
  airC: number;
}

/** Weather context for comparing cities: ERA5 is ~25 km, so it is not a factor inside a city. */
export interface Weather {
  source: string;
  period: string;
  point: LonLat;
  summer: SummerWeather;
  overpass?: OverpassWeather;
}

/** The optional per-city files the pipeline may write (night-<id>.json, landcover/<id>.json, photo/<id>.json, passes-<id>.json). */
export const CITY_FILES = ['night', 'landcover', 'photo', 'passes'] as const;
export type CityFile = (typeof CITY_FILES)[number];

export interface CitySummary {
  id: string;
  name: string;
  nameEn: string;
  country: string;
  center: LonLat;
  bbox: BBox;
  photo?: { url: string; credit: string };
  lstMean: number;
  r2: number;
  weather?: Weather;
  /** Which optional files the city has; absent in older data, and then each is tried. */
  files?: CityFile[];
}

export interface FeatureMeta {
  key: string;
  label: string;
  unit: string;
  description: string;
}

export interface Period {
  label: string;
  lstScenes: number;
  /** UTC times of the scenes in the LST median (optional, newer pipeline runs). */
  sceneTimes?: string[];
  s2Scenes: number;
}

export interface GridInfo {
  cellSizeM: number;
  halfSizeDeg: [number, number];
  count: number;
}

export interface ModelInfo {
  type: string;
  r2Cv: number;
  maeCv: number;
  cv: string;
  baseValue: number;
}

export interface LstStats {
  lstMean: number;
  lstMin: number;
  lstMax: number;
  lstP10: number;
  lstP90: number;
}

export interface GlobalImportance {
  key: string;
  meanAbsShap: number;
  correlation: number;
}

export type ColumnsByFeature = Record<string, number[]>;

/** Surface energy balance terms, W/m²: absorbed sunlight, net radiation, into the ground, heating the air, evaporation. */
export const FLUX_KEYS = ['sAbs', 'rn', 'g', 'h', 'le'] as const;
export type FluxKey = (typeof FLUX_KEYS)[number];
export type Fluxes = Record<FluxKey, number>;

/** Reference thermal properties of one surface material (Oke 1987), for explanation, not per cell. */
export interface SurfaceMaterial {
  key: string;
  label: string;
  /** MJ m⁻³ K⁻¹. */
  heatCapacity: number;
  /** W m⁻¹ K⁻¹. */
  conductivity: number;
  /** Thermal admittance, J m⁻² s⁻½ K⁻¹: how readily the surface takes heat in and gives it back. */
  admittance: number;
}

/** How the energy balance was computed for this city: the overpass weather it used and the city means. */
export interface EnergyMethod {
  localHour: number;
  solarWm2: number;
  airC: number;
  humidityPct: number;
  longwaveDownWm2: number;
  hotAnchorC: number;
  coldAnchorC: number;
  mean: Fluxes;
  surfaces: SurfaceMaterial[];
}

export interface Cells {
  lon: number[];
  lat: number[];
  lst: number[];
  values: ColumnsByFeature;
  shap: ColumnsByFeature;
  /** People living in each cell (WorldPop, modelled); absent in data without the population step. */
  pop?: number[];
  /** Energy balance at the overpass, whole W/m²; rn = g + h + le. Absent without the energy step. */
  energy?: Record<FluxKey, number[]>;
}

export interface Population {
  source: string;
  year: number;
  total: number;
}

export type FacilityType = 'school' | 'kindergarten' | 'clinic' | 'hospital';

export interface Facility {
  /** May be empty: not every school in OSM has a name. */
  name: string;
  type: FacilityType;
  lon: number;
  lat: number;
}

export interface PolygonGeometry {
  type: 'Polygon';
  coordinates: LonLat[][];
}

export interface MultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: LonLat[][][];
}

export interface District {
  name: string;
  geometry: PolygonGeometry | MultiPolygonGeometry;
  lstMean: number;
  cellCount: number;
  shapMean: Record<string, number>;
}

export interface CityDetail {
  city: CitySummary;
  period: Period;
  grid: GridInfo;
  features: FeatureMeta[];
  model: ModelInfo;
  stats: LstStats;
  globalImportance: GlobalImportance[];
  cells: Cells;
  districts: District[];
  population: Population | null;
  facilities: Facility[];
  /** Present exactly when `cells.energy` is. */
  energy: EnergyMethod | null;
}

/** One regression tree of `model-<id>.json`, as parallel arrays over its nodes. */
export interface Tree {
  /** Split feature index into `TreeModel.features`, −1 for a leaf. */
  feature: number[];
  /** Split threshold (go left when x < value, as float32), or the leaf value. */
  value: number[];
  /** Left child; the right one is left + 1. −1 for a leaf. */
  left: number[];
  /** 1 when a missing value goes left. */
  defaultLeft: number[];
}

/** `model-<id>.json`: the city's XGBoost model for "what if", evaluated in the browser. */
export interface TreeModel {
  features: string[];
  baseScore: number;
  trees: Tree[];
  /** Sample rows with the booster's own predictions, written by the pipeline. */
  check?: { rows: number[][]; prediction: number[] };
}
