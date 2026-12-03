import type { BBox, CitySummary } from '../data/contract';
import type { LonLat } from './transect';

/**
 * Finding a place from what the reader types (app spec, section 3): coordinates in the usual ways of writing them,
 * or a name among the city's districts, schools, clinics and the basemap's neighbourhoods.
 */

export type PlaceKind = 'district' | 'facility' | 'neighbourhood' | 'city' | 'coordinates';

export interface PlaceCandidate {
  name: string;
  kind: PlaceKind;
  point: LonLat;
  /** For a city: its id, so picking it opens that city. */
  cityId?: string;
}

const NUMBER = String.raw`[-+]?\d{1,3}(?:[.,]\d+)?`;
const HEMISPHERE = '[NSEWСЮВЗ]';
const COORDINATE_PAIR = new RegExp(String.raw`^\s*(${NUMBER})\s*°?\s*(${HEMISPHERE})?\s*[,;\s]\s*(${NUMBER})\s*°?\s*(${HEMISPHERE})?\s*$`, 'i');

const toNumber = (text: string) => Number(text.replace(',', '.'));
const isLatHemisphere = (h: string | undefined) => h !== undefined && /[NSСЮ]/i.test(h);
const isLonHemisphere = (h: string | undefined) => h !== undefined && /[EWВЗ]/i.test(h);
const negative = (h: string | undefined) => h !== undefined && /[SWЮЗ]/i.test(h);

/**
 * "41.31, 69.28", "41,31 69,28", "41.31N 69.28E" or "69.28 E, 41.31 N" as [lon, lat]. Without letters the order is
 * latitude first, as maps print it, unless the first number cannot be a latitude. Null for anything else.
 */
export function parseCoordinates(text: string): LonLat | null {
  // A decimal comma and a separating comma together ("41,31, 69,28") read as two numbers.
  const match = COORDINATE_PAIR.exec(text.replace(/(\d),(\d)/g, '$1.$2'));
  if (!match) return null;
  const [, firstText = '', firstH, secondText = '', secondH] = match;
  let first = toNumber(firstText);
  let second = toNumber(secondText);
  if (negative(firstH)) first = -Math.abs(first);
  if (negative(secondH)) second = -Math.abs(second);
  const lonFirst = isLonHemisphere(firstH) || isLatHemisphere(secondH) || (!firstH && !secondH && Math.abs(first) > 90);
  const [lon, lat] = lonFirst ? [first, second] : [second, first];
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return [lon, lat];
}

/** Lower case, ё as е, apostrophes and accents dropped: "Mirzo Ulug'bek" and "mirzo ulugbek" match. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[ʻʼ'`’‘"«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** How well a name matches: 3 starts with the query, 2 a word starts with it, 1 contains it, 0 no match. */
function score(name: string, query: string): number {
  const n = normalize(name);
  if (n.startsWith(query)) return 3;
  if (n.split(/[\s\-–№.,()]+/).some((word) => word.startsWith(query))) return 2;
  return n.includes(query) ? 1 : 0;
}

const KIND_RANK: Record<PlaceKind, number> = { coordinates: 0, city: 1, district: 2, neighbourhood: 3, facility: 4 };

/** The best matches, the closest first; one entry per name and kind. At least two letters are needed. */
export function searchPlaces(query: string, candidates: readonly PlaceCandidate[], limit = 8): PlaceCandidate[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const seen = new Set<string>();
  return candidates
    .map((candidate) => ({ candidate, score: score(candidate.name, q) }))
    .filter(({ score: s }) => s > 0)
    .sort((a, b) => b.score - a.score || KIND_RANK[a.candidate.kind] - KIND_RANK[b.candidate.kind] || a.candidate.name.length - b.candidate.name.length)
    .flatMap(({ candidate }) => {
      const key = `${candidate.kind}:${normalize(candidate.name)}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [candidate];
    })
    .slice(0, limit);
}

export const inBox = ([lon, lat]: LonLat, [west, south, east, north]: BBox): boolean => lon >= west && lon <= east && lat >= south && lat <= north;

/** The city whose area holds the point, the current one first; null outside all of them. */
export function cityOf(point: LonLat, cities: readonly CitySummary[], currentId: string): CitySummary | null {
  const ordered = [...cities].sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId));
  return ordered.find((city) => inBox(point, city.bbox)) ?? null;
}

/** The middle of a polygon's outer ring, near enough for a district to fly to. */
export function ringCentre(ring: ReadonlyArray<readonly number[]>): LonLat {
  let lon = 0;
  let lat = 0;
  for (const [x = 0, y = 0] of ring) {
    lon += x;
    lat += y;
  }
  return ring.length ? [lon / ring.length, lat / ring.length] : [0, 0];
}

/** "41.3111° N, 69.2797° E", four decimals: about 10 m. */
export function formatLonLat([lon, lat]: LonLat, decimals = 4): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(decimals)}° ${ns}, ${Math.abs(lon).toFixed(decimals)}° ${ew}`;
}
