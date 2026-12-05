import { parsePasses, type CityPasses } from './passes';
import type { MultiPolygon, Polygon } from 'geojson';
import { boundaryGeometry } from './boundary';
import type { CityDetail, CityFile, CitySummary, TreeModel } from './contract';
import { parseGroundImage, parseLandCover, type GroundImage, type LandCover } from './landcover';
import { parseNight, type NightGrid } from './night';
import { parseCities, parseCityDetail, parseTreeModel } from './parse';
import { parsePhysics, type Physics } from './physics';
import { parsePlanUncertainty, type PlanUncertainty } from './planUncertainty';
import { parseSeb, type SebCity } from './seb';
import { parseValidation, type Validation } from './validation';

const BASE = import.meta.env.BASE_URL;
const DATA_ROOT = `${BASE}data`;
const BOUNDARY_ROOT = `${BASE}boundaries`;

export class MissingDataError extends Error {
  constructor(path: string) {
    super(`No file ${path}`);
    this.name = 'MissingDataError';
  }
}

/** Bytes received so far and, when known, how many there will be in all. */
export interface Download {
  received: number;
  total: number | null;
}

const dataUrl = (file: string): string => `${DATA_ROOT}/${file}`;

async function fetchOk(path: string): Promise<Response> {
  const response = await fetch(dataUrl(path));
  // A dev server answers a missing file with the app's own HTML, so check the type as well as the status.
  const isHtml = response.headers.get('content-type')?.includes('text/html') ?? false;
  if (!response.ok || isHtml) throw new MissingDataError(path);
  return response;
}

/**
 * The size of the body as it will arrive after decoding. Content-Length counts compressed bytes,
 * so it is only trusted for an uncompressed response; otherwise the size measured at build time.
 */
function expectedBytes(response: Response, known: number | undefined): number | null {
  const length = Number(response.headers.get('content-length'));
  if (!response.headers.get('content-encoding') && length > 0) return length;
  return known ?? null;
}

/** The whole body as bytes, reporting progress as it streams in. */
export async function readWithProgress(response: Response, total: number | null, onProgress: (download: Download) => void): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  onProgress({ received, total });
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress({ received, total: total === null ? null : Math.max(total, received) });
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function fetchJson(path: string): Promise<unknown> {
  return (await fetchOk(path)).json();
}

let validation: Promise<Validation | null> | null = null;

/**
 * The MODIS check, if the pipeline wrote one; null when it is missing or unreadable, the page goes on without it.
 * One file for every city, fetched once per session.
 */
export function loadValidation(): Promise<Validation | null> {
  validation ??= fetchJson('validation.json').then(parseValidation, () => null);
  return validation;
}

let physics: Promise<Physics> | null = null;

/** The physics model of each city (`physics.json`); empty when the file is missing or unreadable. Fetched once. */
export function loadPhysics(): Promise<Physics> {
  physics ??= fetchJson('physics.json').then(parsePhysics, () => ({}));
  return physics;
}

let planUncertainty: Promise<PlanUncertainty | null> | null = null;

/** How sure each place of "Where to plant first" is (`plan-uncertainty.json`); null when the file is missing. */
export function loadPlanUncertainty(): Promise<PlanUncertainty | null> {
  planUncertainty ??= fetchJson('plan-uncertainty.json').then(parsePlanUncertainty, () => null);
  return planUncertainty;
}

const treeModels = new Map<string, Promise<TreeModel>>();

/** The city's XGBoost model for "what if", `model-<id>.json`: fetched once, only when the reader opens the block. */
export function loadTreeModel(id: string, season: 'summer' | 'winter' = 'summer'): Promise<TreeModel> {
  const key = `${id}-${season}`;
  let model = treeModels.get(key);
  if (!model) {
    const suffix = season === 'winter' ? '-winter' : '';
    model = fetchJson(`model-${encodeURIComponent(id)}${suffix}.json`).then(parseTreeModel);
    // A failed download may be retried on the next open.
    model.catch(() => treeModels.delete(key));
    treeModels.set(key, model);
  }
  return model;
}

/** The optional files each city declares in cities.json; a city not listed, or without the field, has each one tried. */
const declaredFiles = new Map<string, readonly CityFile[]>();

/** Whether a city may have an optional file: yes when it declares it, or declares nothing (older data). */
export function mayHaveFile(files: readonly CityFile[] | undefined, file: CityFile): boolean {
  return files === undefined || files.includes(file);
}

const declares = (id: string, file: CityFile): boolean => mayHaveFile(declaredFiles.get(id), file);

const nights = new Map<string, Promise<NightGrid | null>>();

/** The city's MODIS night grid, `night-<id>.json`, fetched once per city; null when missing or unreadable. */
export function loadNight(id: string): Promise<NightGrid | null> {
  let night = nights.get(id);
  if (!night) {
    night = declares(id, 'night') ? fetchJson(`night-${encodeURIComponent(id)}.json`).then(parseNight, () => null) : Promise.resolve(null);
    nights.set(id, night);
  }
  return night;
}

const covers = new Map<string, Promise<LandCover | null>>();

/** The city's land cover, `landcover/<id>.json` and the picture beside it, fetched once per city; null when missing. */
export function loadLandCover(id: string): Promise<LandCover | null> {
  let cover = covers.get(id);
  if (!cover) {
    const name = `landcover/${encodeURIComponent(id)}`;
    cover = declares(id, 'landcover')
      ? fetchJson(`${name}.json`).then((raw) => parseLandCover(raw, dataUrl(`${name}.png`)), () => null)
      : Promise.resolve(null);
    covers.set(id, cover);
  }
  return cover;
}

const photos = new Map<string, Promise<GroundImage | null>>();

/** The city's own satellite photo, `photo/<id>.json` and the picture beside it, fetched once per city; null when missing. */
export function loadPhoto(id: string): Promise<GroundImage | null> {
  let photo = photos.get(id);
  if (!photo) {
    const name = `photo/${encodeURIComponent(id)}`;
    photo = declares(id, 'photo')
      ? fetchJson(`${name}.json`).then((raw) => parseGroundImage(raw, dataUrl(`${name}.webp`)), () => null)
      : Promise.resolve(null);
    photos.set(id, photo);
  }
  return photo;
}

const passFiles = new Map<string, Promise<CityPasses | null>>();

/** The city's recent Landsat passes, `passes-<id>.json`, fetched once per city; null when missing or not made for its cells. */
export function loadPasses(id: string, cellCount: number): Promise<CityPasses | null> {
  let passes = passFiles.get(id);
  if (!passes) {
    passes = declares(id, 'passes')
      ? fetchJson(`passes-${encodeURIComponent(id)}.json`).then((raw) => parsePasses(raw, cellCount), () => null)
      : Promise.resolve(null);
    passFiles.set(id, passes);
  }
  return passes;
}

const sebFiles = new Map<string, Promise<SebCity>>();

/**
 * The city's physics inputs per cell, `seb-<id>.json`: fetched once, only when the reader opens "Surfaces (physics)".
 * Rejects when the file is missing or of no use to the solver.
 */
export function loadSeb(id: string): Promise<SebCity> {
  let seb = sebFiles.get(id);
  if (!seb) {
    seb = fetchJson(`seb-${encodeURIComponent(id)}.json`).then((raw) => parseSeb(raw) ?? Promise.reject(new Error(`seb-${id}.json is not usable`)));
    // A failed download may be retried on the next open.
    seb.catch(() => sebFiles.delete(id));
    sebFiles.set(id, seb);
  }
  return seb;
}

/** The published cities; also notes which optional files each one has, so the others are never fetched. */
export async function loadCities(): Promise<CitySummary[]> {
  const cities = parseCities(await fetchJson('cities.json'));
  for (const city of cities) if (city.files) declaredFiles.set(city.id, city.files);
  return cities;
}

/** The raw city file, with download progress. Parsed separately, so a worker can parse its own copy. */
export async function loadCityBytes(id: string, onProgress: (download: Download) => void = () => undefined, season: 'summer' | 'winter' = 'summer'): Promise<Uint8Array> {
  const suffix = season === 'winter' ? '-winter' : '';
  const response = await fetchOk(`${encodeURIComponent(id)}${suffix}.json`);
  return readWithProgress(response, expectedBytes(response, __DATA_BYTES__[id]), onProgress);
}

export function parseCityBytes(bytes: Uint8Array): CityDetail {
  return parseCityDetail(JSON.parse(new TextDecoder().decode(bytes)));
}

/**
 * The city outline shipped with the app, `public/boundaries/<id>.geojson`.
 * Missing or unreadable: null, and the map is simply not clipped.
 */
export async function loadBoundary(id: string): Promise<Polygon | MultiPolygon | null> {
  try {
    const response = await fetch(`${BOUNDARY_ROOT}/${encodeURIComponent(id)}.geojson`);
    if (!response.ok) return null;
    return boundaryGeometry(await response.json());
  } catch {
    return null;
  }
}
