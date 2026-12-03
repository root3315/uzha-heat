import { DEFAULT_LOCALE, isLocale, type Locale } from '../i18n/locale';
import { MEASURE_IDS, type MeasureId } from './areaMeasures';
import { MAX_CORNERS } from './drawnArea';
import { FACTOR_GROUPS } from './factorGroups';
import { MAP_LAYERS, type MapLayer } from './layers';
import { GROUP_HATCH } from './physicsFactors';
import { ISLAND_STATS, type IslandStat } from './stats';
import type { LonLat } from './transect';

/** Five decimals: about a metre, finer than a 200 m cell needs, short enough for a link. */
const DIGITS = 5;
const LANG = 'lang';
const GROUND = 'ground';

/** What lies under the temperature: the drawn map, the satellite photo, or the land cover. */
export type Ground = 'map' | 'satellite' | 'cover';
const GROUNDS: readonly Ground[] = ['map', 'satellite', 'cover'];
const isGround = (value: string | null): value is Ground => GROUNDS.includes(value as Ground);

/** What a shared link carries on top of the city: the picked place, 3D, the ground under the map, and the language. */
export interface SharedView {
  place: LonLat | null;
  threeD: boolean;
  ground: Ground;
  /** Null when the link does not say; the default language then leaves no trace in it. */
  locale: Locale | null;
}

/** `?place=69.24012,41.29871&3d=1&ground=satellite&lang=ru` → the view; anything malformed is ignored, not an error. */
export function readSharedView(search: string): SharedView {
  const params = new URLSearchParams(search);
  const [lon, lat] = (params.get('place') ?? '').split(',').map(Number);
  const place: LonLat | null =
    lon !== undefined && lat !== undefined && Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90
      ? [lon, lat]
      : null;
  const lang = params.get(LANG);
  const ground = params.get(GROUND);
  return { place, threeD: params.get('3d') === '1', ground: isGround(ground) ? ground : 'map', locale: isLocale(lang) ? lang : null };
}

/** The query string for a view; empty when there is nothing beyond the city, so a plain map keeps a plain address. */
export function sharedViewQuery({ place, threeD, ground, locale }: SharedView): string {
  const params = new URLSearchParams();
  if (place) params.set('place', `${place[0].toFixed(DIGITS)},${place[1].toFixed(DIGITS)}`);
  if (threeD) params.set('3d', '1');
  if (ground !== 'map') params.set(GROUND, ground);
  if (locale && locale !== DEFAULT_LOCALE) params.set(LANG, locale);
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

/** Any query string with the language set in it, everything else kept: `lang=ru`, or no `lang` for the default. */
export function withLocale(search: string, locale: Locale): string {
  const params = new URLSearchParams(search);
  if (locale === DEFAULT_LOCALE) params.delete(LANG);
  else params.set(LANG, locale);
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

const AREA = 'area';
/** Four decimals for a drawn area's corners: about ten metres, and a link that stays short. */
const AREA_DIGITS = 4;

/** `?area=69.2401,41.2987_69.2500,41.3000_…` → the drawn area's corners; null when absent or malformed. */
export const readSharedArea = (search: string): LonLat[] | null => readCorners(search, AREA);

function readCorners(search: string, name: string): LonLat[] | null {
  const raw = new URLSearchParams(search).get(name);
  if (!raw) return null;
  const corners = raw.split('_').map((pair) => pair.split(',').map(Number));
  const valid = corners.every((c) => c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0] ?? 0) <= 180 && Math.abs(c[1] ?? 0) <= 90);
  if (!valid || corners.length < 3 || corners.length > MAX_CORNERS) return null;
  return corners.map(([lon = 0, lat = 0]) => [lon, lat]);
}

/** Any query string with the drawn area set in it, or taken out of it; everything else kept. */
export const withArea = (search: string, area: readonly LonLat[] | null): string => withCorners(search, AREA, area);

function withCorners(search: string, name: string, corners: readonly LonLat[] | null): string {
  const params = new URLSearchParams(search);
  if (corners && corners.length >= 3) params.set(name, corners.map(([lon, lat]) => `${lon.toFixed(AREA_DIGITS)},${lat.toFixed(AREA_DIGITS)}`).join('_'));
  else params.delete(name);
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

const LAYER = 'layer';

/** `?layer=kStar` → what the map colours; null when absent or not a layer, so the temperature stays the default. */
export function readSharedLayer(search: string): MapLayer | null {
  const raw = new URLSearchParams(search).get(LAYER);
  return MAP_LAYERS.includes(raw as MapLayer) ? (raw as MapLayer) : null;
}

/** Any query string with the map's layer set in it; the temperature, the default, leaves no trace. */
export function withLayer(search: string, layer: MapLayer): string {
  const params = new URLSearchParams(search);
  if (layer === 'lst') params.delete(LAYER);
  else params.set(LAYER, layer);
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

/** What else the map page has open: the causes' hatching, the people, the day and night swipe, the report. */
export interface SharedPanels {
  causes: boolean;
  people: boolean;
  swipe: boolean;
  report: boolean;
}

const PANEL_PARAMS: Record<keyof SharedPanels, [string, string]> = {
  causes: ['mode', 'causes'],
  people: ['people', '1'],
  swipe: ['swipe', '1'],
  report: ['report', '1'],
};

/** `?mode=causes&people=1&swipe=1&report=1` → what is open; anything else reads as closed. */
export function readSharedPanels(search: string): SharedPanels {
  const params = new URLSearchParams(search);
  const on = (key: keyof SharedPanels) => params.get(PANEL_PARAMS[key][0]) === PANEL_PARAMS[key][1];
  return { causes: on('causes'), people: on('people'), swipe: on('swipe'), report: on('report') };
}

/** Any query string with what is open set in it; what is closed leaves no trace. */
export function withPanels(search: string, panels: SharedPanels): string {
  const params = new URLSearchParams(search);
  for (const key of Object.keys(PANEL_PARAMS) as (keyof SharedPanels)[]) {
    const [name, value] = PANEL_PARAMS[key];
    if (panels[key]) params.set(name, value);
    else params.delete(name);
  }
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

/** `?measure=cool_roofs` → the measure "Try a measure here" opens on; null when absent or unknown. */
export function readSharedMeasure(search: string): MeasureId | null {
  const raw = new URLSearchParams(search).get('measure');
  return MEASURE_IDS.includes(raw as MeasureId) ? (raw as MeasureId) : null;
}

/** What the country page shows: `?part=night`, or the day by default. */
export function readSharedPart(search: string): 'day' | 'night' {
  return new URLSearchParams(search).get('part') === 'night' ? 'night' : 'day';
}

/** Any query string with the country's part of the day set in it; the day, the default, leaves no trace. */
export function withPart(search: string, part: 'day' | 'night'): string {
  const params = new URLSearchParams(search);
  if (part === 'night') params.set('part', 'night');
  else params.delete('part');
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}

/** How the day surface is drawn: smoothed isotherms (the default) or every 200 m cell as stored (app-spec 10.1). */
export type SurfaceView = 'isotherms' | 'pixels';

/** Factor groups that can be left out of the attribution: the statistical groups and the physics groups. */
export const EXCLUDABLE: readonly string[] = [...FACTOR_GROUPS.map((group) => group.id), ...Object.keys(GROUP_HATCH)];

/** The reader's analysis choices (app-spec 5, 10): each leaves no trace in the address while it is the default. */
export interface SharedAnalysis {
  /** `stat=mean`; the median by default. */
  stat: IslandStat;
  /** `exclude=shade,green`: factor groups left out of the attribution, in a fixed order. */
  exclude: string[];
  /** `view=pixels`. */
  view: SurfaceView;
  /** `top=kStar`: a second layer over the main one. */
  top: MapLayer | null;
  /** `ref=lon,lat_…`: the reader's own reference area for the drawn area's heat island, in place of the ring. */
  reference: LonLat[] | null;
}

const REFERENCE = 'ref';

export function readSharedAnalysis(search: string): SharedAnalysis {
  const params = new URLSearchParams(search);
  const stat = params.get('stat');
  const listed = (params.get('exclude') ?? '').split(',');
  const top = params.get('top');
  return {
    stat: ISLAND_STATS.includes(stat as IslandStat) ? (stat as IslandStat) : 'median',
    exclude: EXCLUDABLE.filter((id) => listed.includes(id)),
    view: params.get('view') === 'pixels' ? 'pixels' : 'isotherms',
    top: MAP_LAYERS.includes(top as MapLayer) ? (top as MapLayer) : null,
    reference: readCorners(search, REFERENCE),
  };
}

/** Any query string with the analysis choices set in it; the defaults leave no trace, everything else is kept. */
export function withAnalysis(search: string, { stat, exclude, view, top, reference }: SharedAnalysis): string {
  const params = new URLSearchParams(withCorners(search, REFERENCE, reference));
  const set = (name: string, value: string | null) => (value ? params.set(name, value) : params.delete(name));
  set('stat', stat === 'median' ? null : stat);
  set('exclude', EXCLUDABLE.filter((id) => exclude.includes(id)).join(',') || null);
  set('view', view === 'pixels' ? view : null);
  set('top', top);
  const query = params.toString().replace(/%2C/g, ',');
  return query ? `?${query}` : '';
}
