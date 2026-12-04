import type { FeatureCollection, LineString, MultiPolygon, Polygon, Position } from 'geojson';
import type { CityDetail } from '../data/contract';
import type { Status } from './dataStatus';
import type { NightGrid } from '../data/night';
import { buildField } from './field';
import type { CellGrid } from './grid';
import { CLASS_COUNT, classOf, isothermGeometry, isothermLevels, outsideOf, type IsolineProperties, type IsothermLevels, type LabelAnchor } from './isotherms';
import type { PhysicsCells, PhysicsField } from './physicsLayers';
import { quantile } from './stats';

/**
 * What the map can colour (app-spec 10.2): the satellite's surface temperature by day and night; the physics model's
 * outputs; the older energy split for cities without the physics; the urban form the physics stands on.
 */
export const MAP_LAYERS = ['lst', 'night', 'pass', 'tModel', 'gap', 'rn', 'kStar', 'lStar', 'sensible', 'latent', 'storage', 'qf', 'h', 'le', 'g', 'svf', 'hw', 'albedo'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];
/** The older energy split from the city file (`cells.energy`). */
export type FluxLayer = 'h' | 'le' | 'g';

export const LAYER_GROUPS = ['observed', 'model', 'form'] as const;
export type LayerGroup = (typeof LAYER_GROUPS)[number];
/** How a value came about (app-spec 4); a drawn layer is never missing. */
export type LayerStatus = Exclude<Status, 'missing'>;
export type LayerUnit = 'celsius' | 'kelvin' | 'watts' | 'ratio';
/**
 * Where the values come from: the city file, the MODIS night file, the physics model solved in the browser, or the
 * physics model's own inputs (`seb-<id>.json`), read as they are.
 */
export type LayerSource = 'landsat' | 'modis' | 'energy' | 'physics' | 'physicsInputs';

export interface LayerSpec {
  group: LayerGroup;
  status: LayerStatus;
  unit: LayerUnit;
  source: LayerSource;
  /** Sequential low to high; `reversed` where more of it cools (its colours run the other way); `diverging` around 0. */
  scale: 'sequential' | 'reversed' | 'diverging';
  /** The physics model's value per cell behind the layer. */
  field?: PhysicsField;
}

const physics = (group: LayerGroup, status: LayerStatus, unit: LayerUnit, field: PhysicsField, scale: LayerSpec['scale'] = 'sequential'): LayerSpec => ({
  group,
  status,
  unit,
  source: group === 'form' ? 'physicsInputs' : 'physics',
  scale,
  field,
});

export const LAYER_SPECS: Readonly<Record<MapLayer, LayerSpec>> = {
  lst: { group: 'observed', status: 'observed', unit: 'celsius', source: 'landsat', scale: 'sequential' },
  night: { group: 'observed', status: 'observed', unit: 'celsius', source: 'modis', scale: 'sequential' },
  pass: { group: 'observed', status: 'observed', unit: 'celsius', source: 'landsat', scale: 'sequential' },
  tModel: physics('model', 'modelled', 'celsius', 'tModel'),
  gap: physics('model', 'modelled', 'kelvin', 'gap', 'diverging'),
  rn: physics('model', 'modelled', 'watts', 'rn'),
  kStar: physics('model', 'modelled', 'watts', 'kStar'),
  lStar: physics('model', 'modelled', 'watts', 'lStar'),
  sensible: physics('model', 'modelled', 'watts', 'h'),
  latent: physics('model', 'modelled', 'watts', 'le', 'reversed'),
  storage: physics('model', 'modelled', 'watts', 'dqs'),
  qf: physics('model', 'estimated', 'watts', 'qf'),
  h: { group: 'model', status: 'estimated', unit: 'watts', source: 'energy', scale: 'sequential' },
  le: { group: 'model', status: 'estimated', unit: 'watts', source: 'energy', scale: 'reversed' },
  g: { group: 'model', status: 'estimated', unit: 'watts', source: 'energy', scale: 'sequential' },
  svf: physics('form', 'derived', 'ratio', 'svf', 'reversed'),
  hw: physics('form', 'derived', 'ratio', 'hw'),
  albedo: physics('form', 'derived', 'ratio', 'albedo', 'reversed'),
};

/**
 * Layers that are not temperatures (W/m², shares) are drawn in ink, light to dark: colour on this site means degrees.
 * The alpha of each class, low to high.
 */
export const INK_ALPHA = [0.06, 0.12, 0.2, 0.3, 0.42, 0.56, 0.7] as const;
export const isInkLayer = (layer: MapLayer): boolean => LAYER_SPECS[layer].unit === 'watts' || LAYER_SPECS[layer].unit === 'ratio';

export const isFluxLayer = (layer: MapLayer): layer is FluxLayer => LAYER_SPECS[layer].source === 'energy';
/** Drawn from the whole-city physics solve: its outputs, and the urban form read from its inputs on the way. */
export const isPhysicsLayer = (layer: MapLayer): boolean => LAYER_SPECS[layer].field !== undefined;

/** The physics layers the older energy split stands in for, in a city that has only that. */
const STAND_IN: Partial<Record<MapLayer, FluxLayer>> = { sensible: 'h', latent: 'le', storage: 'g' };

/** Whether the city has the physics model: still being checked, published, or not (its fit too weak to publish). */
export type PhysicsAvailability = 'checking' | 'published' | 'unpublished';

/** Why a layer is in the menu but cannot be drawn. */
export type LayerBlock = 'noPhysics';

export interface MenuItem {
  layer: MapLayer;
  /** null: it can be drawn. */
  blocked: LayerBlock | null;
}

export interface MenuGroup {
  group: LayerGroup;
  items: MenuItem[];
}

/**
 * The group after which the menu says why layers are greyed out: the last one that has such a layer, −1 for none.
 * The reason is the same for every one of them, so it is said once.
 */
export function reasonGroup(menu: readonly MenuGroup[]): number {
  for (let i = menu.length - 1; i >= 0; i--) if (menu[i]?.items.some((item) => item.blocked !== null)) return i;
  return -1;
}

/**
 * The layer menu for this city, by group. The temperature always; the night once its file is in. With the physics
 * published its layers replace the older energy split; without it they stay in the menu, greyed out with the reason,
 * except where the older split stands in.
 */
export function layerMenu(detail: CityDetail, night: NightGrid | null, physics: PhysicsAvailability, hasPasses = false): MenuGroup[] {
  const energy = detail.cells.energy !== undefined;
  const item = (layer: MapLayer): MenuItem | null => {
    const spec = LAYER_SPECS[layer];
    if (layer === 'night') return night ? { layer, blocked: null } : null;
    if (layer === 'pass') return hasPasses ? { layer, blocked: null } : null;
    if (spec.source === 'energy') return energy && physics === 'unpublished' ? { layer, blocked: null } : null;
    if (!isPhysicsLayer(layer)) return { layer, blocked: null };
    if (physics === 'published') return { layer, blocked: null };
    if (physics === 'checking') return null;
    const standIn = STAND_IN[layer];
    return standIn && energy ? null : { layer, blocked: 'noPhysics' };
  };
  return LAYER_GROUPS.map((group) => ({
    group,
    items: MAP_LAYERS.filter((layer) => LAYER_SPECS[layer].group === group)
      .map(item)
      .filter((entry): entry is MenuItem => entry !== null),
  })).filter((group) => group.items.length > 0);
}

/** The layers that can be drawn now, in menu order. */
export const drawableLayers = (menu: readonly MenuGroup[]): MapLayer[] =>
  menu.flatMap((group) => group.items.filter((item) => item.blocked === null).map((item) => item.layer));

/** Round multiples of a power of ten a step may take: 20, 25, 30, 40, 50, 60, 80 W/m² all read as round numbers. */
const NICE = [1, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The smallest round step (`NICE` times a power of ten) that is at least `raw`; 1 for nothing to span. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const nice = NICE.find((m) => m * power >= raw * (1 - 1e-9)) ?? 10;
  return nice * power;
}

/** Decimals a step needs to be written exactly: 50 → 0, 2.5 → 1, 0.02 → 2. */
export function stepDigits(step: number): number {
  for (let digits = 0; digits < 4; digits++) {
    const scaled = step * 10 ** digits;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) return digits;
  }
  return 4;
}

/** Share of the cells left outside the scale at each end: a few extreme cells must not flatten the rest. */
const TAIL = 0.05;

/** Classes of a layer and how to show them: the palette step of each class, low to high, and the decimals of a label. */
export interface LayerScale extends IsothermLevels {
  colours: number[];
  digits: number;
}

const finiteOf = (values: ArrayLike<number>): number[] => Array.from(values).filter((v) => Number.isFinite(v));
const snap = (value: number, digits: number): number => Number(value.toFixed(digits));

/**
 * Classes of a flux (or any cell value): CLASS_COUNT − 1 thresholds on round values, centred on the middle 90% of the
 * cells and spanning it. Every second threshold is major (a heavier line, labelled first).
 */
export function fluxLevels(values: ArrayLike<number>): IsothermLevels {
  const finite = finiteOf(values);
  const lo = quantile(finite, TAIL);
  const hi = quantile(finite, 1 - TAIL);
  const count = CLASS_COUNT - 1;
  const step = niceStep((hi - lo) / (count - 1));
  const digits = stepDigits(step);
  const middle = (lo + hi) / 2;
  const first = Number.isFinite(middle) ? Math.round((middle - ((count - 1) / 2) * step) / step) * step : 0;
  const thresholds = Array.from({ length: count }, (_, i) => snap(first + i * step, digits));
  const major = thresholds.filter((t) => Math.round(t / step) % 2 === 0);
  const median = quantile(finite, 0.5);
  return { thresholds, neutral: Number.isFinite(median) ? classOf({ thresholds, neutral: 0, major }, median) : 0, major };
}

/** Palette steps of a diverging scale: cool, pale cool, the quiet ground colour around 0, pale warm, warm. */
export const DIVERGING_COLOURS = [0, 1, 2, 3, 5];

/**
 * Classes centred on 0, for observed minus modelled: −s … s is the quiet middle, then up to ±2s, then beyond; s is
 * round, so that ±2s spans most of the cells.
 */
export function divergingLevels(values: ArrayLike<number>): IsothermLevels {
  const finite = finiteOf(values);
  const reach = Math.max(Math.abs(quantile(finite, TAIL)), Math.abs(quantile(finite, 1 - TAIL)));
  const step = niceStep(reach / 2.5);
  const thresholds = [-2, -1, 1, 2].map((m) => snap(m * step, stepDigits(step)));
  return { thresholds, neutral: 2, major: [thresholds[0] ?? 0, thresholds[3] ?? 0] };
}

/** The scale a layer is drawn on, from its values. */
export function layerScale(layer: MapLayer, values: ArrayLike<number>): LayerScale {
  const { scale } = LAYER_SPECS[layer];
  if (scale === 'diverging') {
    const levels = divergingLevels(values);
    return { ...levels, colours: DIVERGING_COLOURS, digits: stepDigits(Math.abs(levels.thresholds[2] ?? 1)) };
  }
  const levels = fluxLevels(values);
  const classes = levels.thresholds.length + 1;
  const colours = Array.from({ length: classes }, (_, k) => (scale === 'reversed' ? classes - 1 - k : k));
  const step = (levels.thresholds[1] ?? 1) - (levels.thresholds[0] ?? 0);
  return { ...levels, colours, digits: stepDigits(Number(step.toFixed(6))) };
}

/** Night classes: 1° steps around the median night, the median in the quiet middle step as on the day map. */
export function nightLevels(night: NightGrid): LayerScale {
  const levels = isothermLevels(night.median, 1);
  return { ...levels, colours: Array.from({ length: levels.thresholds.length + 1 }, (_, k) => k), digits: 0 };
}

export interface LegendClass {
  /** Palette step, 0–6. */
  colour: number;
  /** Floor and ceiling of the class; null at the open ends. */
  from: number | null;
  to: number | null;
}

/** The legend of a layer: its classes from low to high values, each with its colour. */
export function legendClasses(scale: LayerScale): LegendClass[] {
  const { thresholds, colours } = scale;
  return Array.from({ length: thresholds.length + 1 }, (_, k) => ({
    colour: colours[k] ?? k,
    from: k === 0 ? null : (thresholds[k - 1] ?? null),
    to: k === thresholds.length ? null : (thresholds[k] ?? null),
  }));
}

/** A shape on an extra layer: its class `k` and the palette step `c` it is drawn in. */
export interface OverlayClass {
  k: number;
  c: number;
}

/** A cell value drawn as the temperature is: stepped bands and their lines over a smooth surface. */
export interface ContourOverlay {
  kind: 'contours';
  layer: MapLayer;
  scale: LayerScale;
  bands: FeatureCollection<MultiPolygon, OverlayClass>;
  lines: FeatureCollection<LineString, IsolineProperties>;
  anchors: LabelAnchor[];
  /** Where the layer has no value, painted as no data: everything outside its cells with a value. */
  gaps: FeatureCollection<Polygon>;
}

/** A temperature as stored, never smoothed: the night's 1 km MODIS pixels, or the day's 200 m cells. */
export interface PixelOverlay {
  kind: 'pixels';
  layer: 'night' | 'lst' | 'pass';
  scale: LayerScale;
  pixels: FeatureCollection<Polygon, OverlayClass & { t: number }>;
}

export type MapOverlay = ContourOverlay | PixelOverlay;

/**
 * A cell value over the city (`values` in cell order, NaN where there is none) as smooth stepped bands; heavy, so
 * best in a worker. A cell without a value is left as a gap, never filled from its neighbours.
 */
export function cellContours(grid: CellGrid, values: readonly number[], layer: MapLayer): ContourOverlay {
  const scale = layerScale(layer, values);
  const geometry = isothermGeometry(buildField(grid, values, { valuesOnly: true }), scale);
  return {
    kind: 'contours',
    layer,
    scale,
    bands: {
      type: 'FeatureCollection',
      features: geometry.bands.features.map((band) => ({ ...band, properties: { k: band.properties.k, c: scale.colours[band.properties.k] ?? band.properties.k } })),
    },
    lines: geometry.lines,
    anchors: geometry.anchors,
    gaps: outsideOf(geometry.coverage),
  };
}

/** A point of the sinusoidal grid in degrees. */
export function sinusoidalToLonLat(night: NightGrid, x: number, y: number): Position {
  const lat = y / night.radiusM;
  return [((x / (night.radiusM * Math.cos(lat))) * 180) / Math.PI, (lat * 180) / Math.PI];
}

export function lonLatToSinusoidal(night: NightGrid, lon: number, lat: number): [number, number] {
  const phi = (lat * Math.PI) / 180;
  return [night.radiusM * ((lon * Math.PI) / 180) * Math.cos(phi), night.radiusM * phi];
}

/** Every pixel with a value as its own quadrilateral, corners exact on the sinusoidal grid. */
export function nightPixels(night: NightGrid): PixelOverlay {
  const scale = nightLevels(night);
  const { x0, y0, pixelM, nx, ny, values } = night;
  const features: PixelOverlay['pixels']['features'] = [];
  for (let row = 0; row < ny; row++) {
    for (let col = 0; col < nx; col++) {
      const t = values[row * nx + col] ?? Number.NaN;
      if (Number.isNaN(t)) continue;
      const left = x0 + col * pixelM;
      const top = y0 - row * pixelM;
      const corner = (dx: number, dy: number) => sinusoidalToLonLat(night, left + dx * pixelM, top - dy * pixelM);
      const ring = [corner(0, 0), corner(0, 1), corner(1, 1), corner(1, 0), corner(0, 0)];
      const k = classOf(scale, t);
      features.push({ type: 'Feature', properties: { k, c: scale.colours[k] ?? k, t }, geometry: { type: 'Polygon', coordinates: [ring] } });
    }
  }
  return { kind: 'pixels', layer: 'night', scale, pixels: { type: 'FeatureCollection', features } };
}

/** The day's isotherm classes as a layer scale: the palette step of each class is the class itself. */
export function surfaceScale(levels: IsothermLevels): LayerScale {
  return { ...levels, colours: Array.from({ length: levels.thresholds.length + 1 }, (_, k) => k), digits: 0 };
}

/** Every 200 m cell with a value as its own square, in the colour of its class; a cell without one is not drawn. */
export function cellPixels(detail: CityDetail, values: ArrayLike<number>, scale: LayerScale, layer: PixelOverlay['layer']): PixelOverlay {
  const { lon, lat } = detail.cells;
  const [dx, dy] = detail.grid.halfSizeDeg;
  const features: PixelOverlay['pixels']['features'] = [];
  for (let i = 0; i < values.length; i++) {
    const t = values[i] ?? Number.NaN;
    if (!Number.isFinite(t)) continue;
    const x = lon[i] ?? 0;
    const y = lat[i] ?? 0;
    const ring = [
      [x - dx, y - dy],
      [x + dx, y - dy],
      [x + dx, y + dy],
      [x - dx, y + dy],
      [x - dx, y - dy],
    ];
    const k = classOf(scale, t);
    features.push({ type: 'Feature', properties: { k, c: scale.colours[k] ?? k, t }, geometry: { type: 'Polygon', coordinates: [ring] } });
  }
  return { kind: 'pixels', layer, scale, pixels: { type: 'FeatureCollection', features } };
}

/**
 * The day surface pixel by pixel (app-spec 10.1): each 200 m cell with a temperature as its own square, in the colour of
 * its isotherm class. Nothing is smoothed or filled in.
 */
export function surfacePixels(detail: CityDetail, levels: IsothermLevels): PixelOverlay {
  return cellPixels(detail, detail.cells.lst, surfaceScale(levels), 'lst');
}

/**
 * One Landsat pass cell by cell, on its own scale: a winter morning is 20° colder than the summer map, and on the summer
 * colours it would be one flat blue. Its own scale shows where the city is hot that morning.
 */
export function passPixels(detail: CityDetail, values: ArrayLike<number>): PixelOverlay {
  return cellPixels(detail, values, layerScale('pass', values), 'pass');
}

/**
 * How a second layer is drawn over the main one (app-spec 10.3). Colour on this site means degrees: two temperature
 * layers filled one over the other would mix into colours that mean nothing, so a colour layer over a colour layer
 * (or over the land cover's own palette) is drawn as its class edges only, in its colours. Ink layers stay filled.
 */
export function topDrawing(main: MapLayer, top: MapLayer, coverGround: boolean): 'fill' | 'lines' {
  if (isInkLayer(top)) return 'fill';
  return !isInkLayer(main) || coverGround ? 'lines' : 'fill';
}

/** The night temperature of the pixel under a point; NaN off the grid or where MODIS has no value. */
export function nightAt(night: NightGrid, lon: number, lat: number): number {
  const [x, y] = lonLatToSinusoidal(night, lon, lat);
  const col = Math.floor((x - night.x0) / night.pixelM);
  const row = Math.floor((night.y0 - y) / night.pixelM);
  if (col < 0 || row < 0 || col >= night.nx || row >= night.ny) return Number.NaN;
  return night.values[row * night.nx + col] ?? Number.NaN;
}

/** The value of a cell layer in one cell; NaN where it has none, or before its data is in. */
export function layerValueAt(detail: CityDetail, physicsCells: PhysicsCells | null, layer: MapLayer, cell: number): number {
  const { field } = LAYER_SPECS[layer];
  if (field) return physicsCells?.[field][cell] ?? Number.NaN;
  if (isFluxLayer(layer)) return detail.cells.energy?.[layer][cell] ?? Number.NaN;
  return layer === 'lst' ? (detail.cells.lst[cell] ?? Number.NaN) : Number.NaN;
}
