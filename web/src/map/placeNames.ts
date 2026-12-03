import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Locale } from '../i18n/locale';
import { placeName, type FoundName, type NamedLine, type NamedPoint } from '../domain/placeName';
import { siteAt, type Site, type SiteFeature } from '../domain/sites';
import type { AreaGeometry } from '../domain/stats';
import type { LonLat } from '../domain/transect';
import { SOURCE } from './style';

/** Parts of a city that people name a place by; the city itself and countries are too coarse. */
const PLACE_CLASSES = new Set(['suburb', 'quarter', 'neighbourhood', 'village', 'hamlet', 'isolated_dwelling']);

/** The basemap's own name fields for each language, best first; `name` (the local name) is the last resort for both. */
const NAME_FIELDS: Record<Locale, readonly string[]> = {
  en: ['name:en', 'name_en', 'name:latin', 'name_int'],
  ru: ['name:ru'],
};

function nameOf(feature: { properties: Record<string, unknown> }, locale: Locale): string | null {
  const props = feature.properties;
  for (const field of [...NAME_FIELDS[locale], 'name']) {
    const name = props[field];
    if (typeof name === 'string' && name.trim()) return name.trim();
  }
  return null;
}

/** Neighbourhoods and villages the basemap names in the tiles it has loaded. */
export function namedPoints(map: MapLibreMap, locale: Locale): NamedPoint[] {
  return map.querySourceFeatures(SOURCE.basemap, { sourceLayer: 'place' }).flatMap((feature) => {
    const name = nameOf(feature, locale);
    const cls = feature.properties.class;
    if (!name || typeof cls !== 'string' || !PLACE_CLASSES.has(cls) || feature.geometry.type !== 'Point') return [];
    const [lon = 0, lat = 0] = feature.geometry.coordinates;
    return [{ name, point: [lon, lat] as LonLat }];
  });
}

function namedStreets(map: MapLibreMap, locale: Locale): NamedLine[] {
  return map.querySourceFeatures(SOURCE.basemap, { sourceLayer: 'transportation_name' }).flatMap((feature) => {
    const name = nameOf(feature, locale);
    if (!name) return [];
    const { geometry } = feature;
    if (geometry.type === 'LineString') return [{ name, line: geometry.coordinates as LonLat[] }];
    if (geometry.type === 'MultiLineString') return geometry.coordinates.map((line) => ({ name, line: line as LonLat[] }));
    return [];
  });
}

/** Nearest name the basemap has already loaded around the point, else the district; null when neither. */
export function nameFromBasemap(map: MapLibreMap, point: LonLat, district: string | null, locale: Locale): FoundName | null {
  if (!map.getSource(SOURCE.basemap)) return placeName(point, [], [], district, locale);
  return placeName(point, namedPoints(map, locale), namedStreets(map, locale), district, locale);
}

function areaOf(geometry: GeoJSON.Geometry): AreaGeometry | null {
  return geometry.type === 'Polygon' || geometry.type === 'MultiPolygon' ? (geometry as AreaGeometry) : null;
}

function linesOf(geometry: GeoJSON.Geometry): LonLat[][] {
  if (geometry.type === 'LineString') return [geometry.coordinates as LonLat[]];
  if (geometry.type === 'MultiLineString') return geometry.coordinates as LonLat[][];
  return [];
}

/** Airfields and rail yards the basemap has loaded around the point; null when it is neither, or tiles are not in. */
export function siteFromBasemap(map: MapLibreMap, point: LonLat, locale: Locale): Site | null {
  const features = siteFeatures(map, locale);
  return features ? siteAt(point, features) : null;
}

/** The sites under several points, the basemap read once for all of them: each read decodes every tile in view. */
export function sitesFromBasemap(map: MapLibreMap, points: readonly LonLat[], locale: Locale): (Site | null)[] {
  const features = siteFeatures(map, locale);
  return points.map((point) => (features ? siteAt(point, features) : null));
}

function siteFeatures(map: MapLibreMap, locale: Locale): SiteFeature[] | null {
  if (!map.getSource(SOURCE.basemap)) return null;
  const query = (sourceLayer: string) => map.querySourceFeatures(SOURCE.basemap, { sourceLayer });
  const text = (value: unknown) => (typeof value === 'string' ? value : null);
  const features: SiteFeature[] = [];
  for (const layer of ['aeroway', 'landuse'] as const) {
    for (const f of query(layer)) {
      const area = areaOf(f.geometry);
      const cls = text(f.properties.class);
      if (area && cls) features.push({ layer, cls, area });
    }
  }
  for (const f of query('transportation')) {
    if (f.properties.class !== 'rail') continue;
    for (const line of linesOf(f.geometry)) features.push({ layer: 'transportation', cls: 'rail', service: text(f.properties.service), line });
  }
  for (const f of query('aerodrome_label')) {
    const name = nameOf(f, locale);
    if (name && f.geometry.type === 'Point') features.push({ layer: 'aerodrome_label', name, point: f.geometry.coordinates as LonLat });
  }
  return features;
}
