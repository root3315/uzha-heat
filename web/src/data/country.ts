/**
 * `country.json`: the surface heat island of every regional centre of Uzbekistan by day and by night from MODIS at 1 km,
 * and two pictures of the summer surface over the whole country. Written by `python -m pipeline.country`.
 */
import type { LonLat } from './contract';
import { isNumber, isObject } from './parse';

export type BBox4 = [number, number, number, number];

export interface SideValue {
  /** Median urban minus median ring, °C. */
  suhi: number;
  urban: number;
  ring: number;
  urbanPixels: number;
  ringPixels: number;
}

export interface CountryCity {
  id: string;
  name: string;
  nameEn: string;
  region: string;
  regionEn: string;
  center: LonLat;
  regionalCentre: boolean;
  day: SideValue | null;
  night: SideValue | null;
  /** Why a value is missing; null when both are there. */
  reason: string | null;
  /** The city has a 200 m map. */
  detail: boolean;
}

export interface CountryImage {
  url: string;
  bounds: BBox4;
  /** Six class breaks, °C, between the seven colours of the picture. */
  breaks: number[];
  overpassLocal: string;
}

export interface Country {
  product: string;
  period: string;
  method: string;
  methodRu: string;
  border: string;
  images: { day: CountryImage | null; night: CountryImage | null };
  cities: CountryCity[];
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isBox = (v: unknown): v is BBox4 => Array.isArray(v) && v.length === 4 && v.every(isNumber);
const isPoint = (v: unknown): v is LonLat => Array.isArray(v) && v.length === 2 && v.every(isNumber);

function parseSide(v: unknown): SideValue | null {
  if (!isObject(v)) return null;
  const { suhi, urban, ring, urbanPixels, ringPixels } = v;
  return isNumber(suhi) && isNumber(urban) && isNumber(ring) && isNumber(urbanPixels) && isNumber(ringPixels) ? { suhi, urban, ring, urbanPixels, ringPixels } : null;
}

function parseImage(v: unknown): CountryImage | null {
  if (!isObject(v) || !isText(v.url) || !isBox(v.bounds)) return null;
  const breaks = Array.isArray(v.breaks) && v.breaks.every(isNumber) ? (v.breaks as number[]) : [];
  return { url: v.url, bounds: v.bounds, breaks, overpassLocal: isText(v.overpassLocal) ? v.overpassLocal : '' };
}

function parseCity(v: unknown): CountryCity | null {
  if (!isObject(v) || !isText(v.id) || !isText(v.name) || !isPoint(v.center)) return null;
  return {
    id: v.id,
    name: v.name,
    nameEn: isText(v.nameEn) ? v.nameEn : v.name,
    region: isText(v.region) ? v.region : '',
    regionEn: isText(v.regionEn) ? v.regionEn : isText(v.region) ? v.region : '',
    center: v.center,
    regionalCentre: v.regionalCentre === true,
    day: parseSide(v.day),
    night: parseSide(v.night),
    reason: isText(v.reason) ? v.reason : null,
    detail: v.detail === true,
  };
}

/** Lenient: a malformed city is dropped; a file without cities is null. */
export function parseCountry(raw: unknown): Country | null {
  if (!isObject(raw) || !Array.isArray(raw.cities)) return null;
  const cities = raw.cities.flatMap((c) => parseCity(c) ?? []);
  if (!cities.length) return null;
  const images = isObject(raw.images) ? raw.images : {};
  return {
    product: isText(raw.product) ? raw.product : 'MODIS',
    period: isText(raw.period) ? raw.period : '',
    method: isText(raw.method) ? raw.method : '',
    methodRu: isText(raw.methodRu) ? raw.methodRu : isText(raw.method) ? raw.method : '',
    border: isText(raw.border) ? raw.border : '',
    images: { day: parseImage(images.day), night: parseImage(images.night) },
    cities,
  };
}

const countries = new Map<string, Promise<Country | null>>();

/** The country file, fetched once; null when it is missing or unreadable. */
export function loadCountry(base = import.meta.env.BASE_URL, season: 'summer' | 'winter' = 'summer'): Promise<Country | null> {
  const key = `${base}-${season}`;
  let pending = countries.get(key);
  if (!pending) {
    const file = season === 'winter' ? 'country-winter.json' : 'country.json';
    pending = fetch(`${base}data/${file}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(parseCountry)
      .catch(() => null);
    countries.set(key, pending);
  }
  return pending;
}
