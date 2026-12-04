import type { CursorLead } from './demoCursor';

/**
 * The demo tour: one stop per thing the site does, each an address and, where useful, the element to bring into view
 * and a short scripted move (typing a search, opening a menu, sliding the day and night bar). The step lives in the
 * address (`?tour=3`, `&auto=1` to play on its own), so a reload or a shared link resumes it.
 */

/** A move a stop makes on its own once its page is there: what a presenter would otherwise do by hand. */
export type TourScript =
  | 'marks'
  | 'hover'
  | 'search'
  | 'ground'
  | 'fly'
  | 'section'
  | 'other'
  | 'menu'
  | 'passes'
  | 'swipe'
  | 'rows'
  | 'draw'
  | 'slider'
  | 'export'
  | 'checks';

export interface TourStop {
  id: string;
  /** Path under the site's base, without the query. */
  path: string;
  /** What the stop opens on the page, as a query without `?`: a map layer, a drawn area, the causes, the report. */
  query?: string;
  /** CSS selector of what to scroll into view once the page is there. */
  focus?: string;
  /** Where the element lands: at the top for a block of the panel, the least scroll for something on the map. */
  block?: 'start' | 'nearest';
  /** The element is a `<details>` the stop opens. */
  open?: boolean;
  /** How long the stop stays when the tour plays on its own, from the moment its page has settled, ms. */
  durationMs: number;
  /** A move made on the page once it has settled. */
  script?: TourScript;
  /**
   * Playing on its own, the pointer clicks the controls that lead here on the stop before (the Night pill, Tashkent on
   * the country map, the layer in the Layers menu), at the end of that stop's time.
   */
  lead?: CursorLead;
  /** When the stop's own moves are over, ms from the moment it is ready: the lead into the next stop comes after. */
  movesMs?: number;
}

/**
 * A drawn area over the hot, dense west of Tashkent (Chilonzor and Uchtepa): about 2.5 km across, around cells near
 * 48 °C where the most people live, against a city mean near 44 °C (tashkent.json).
 */
export const TOUR_AREA = '69.1985,41.3304_69.1842,41.3226_69.1897,41.3100_69.2073,41.3100_69.2128,41.3226';

/** A cell in that west, near 50 °C with some 350 residents (tashkent.json): the place the tour clicks. */
export const TOUR_PLACE = '69.20432,41.31999';

/**
 * A reference the draw stop measures the area against instead of its ring: a triangle of about 2 km in the countryside
 * just west of the city line (near 69.14° E at this latitude, tashkent.geojson), some 6 km from the area.
 */
export const TOUR_REFERENCE: readonly [number, number][] = [
  [69.105, 41.326],
  [69.127, 41.314],
  [69.106, 41.3],
];

/** The area's corners, for the stop that draws it one by one. */
export const tourAreaCorners = (): [number, number][] => TOUR_AREA.split('_').map((pair) => pair.split(',').map(Number) as [number, number]);

export const TOUR: readonly TourStop[] = [
  { id: 'country', path: 'uzbekistan', durationMs: 8000, script: 'marks', movesMs: 5000 },
  { id: 'night', path: 'uzbekistan', query: 'part=night', focus: '.country__parts', block: 'nearest', durationMs: 7000, lead: { clicks: 1 }, movesMs: 1000 },
  { id: 'city', path: 'map/tashkent', focus: '.figure', durationMs: 10000, script: 'hover', lead: { clicks: 1 }, movesMs: 6800 },
  { id: 'search', path: 'map/tashkent', focus: '.find', block: 'nearest', durationMs: 11000, script: 'search', movesMs: 7400 },
  { id: 'place', path: 'map/tashkent', query: `place=${TOUR_PLACE}`, focus: '.panel__title', durationMs: 10000, script: 'ground', lead: { clicks: 1 }, movesMs: 9400 },
  { id: 'fly', path: 'map/tashkent', durationMs: 14000, script: 'fly', movesMs: 11900 },
  { id: 'causes', path: 'map/tashkent', query: 'mode=causes', focus: '.tool__section', block: 'nearest', durationMs: 10000, script: 'section', lead: { clicks: 1 }, movesMs: 7800 },
  { id: 'physics', path: 'map/tashkent', focus: '.factors', durationMs: 10500, script: 'other', lead: { clicks: 1 }, movesMs: 6400 },
  { id: 'layers', path: 'map/tashkent', query: 'layer=kStar', focus: '.layer-key', block: 'nearest', durationMs: 15000, script: 'menu', lead: { clicks: 2 }, movesMs: 10800 },
  { id: 'passes', path: 'map/tashkent', query: 'layer=pass', focus: '.layer-key', block: 'nearest', durationMs: 9500, script: 'passes', lead: { clicks: 2 }, movesMs: 7400 },
  { id: 'swipe', path: 'map/tashkent', query: 'swipe=1', focus: '.swipe__bar', block: 'nearest', durationMs: 10000, script: 'swipe', lead: { clicks: 1 }, movesMs: 7800 },
  { id: 'exposure', path: 'map/tashkent', query: 'people=1', focus: '.exposure-block', open: true, durationMs: 9000, script: 'rows', lead: { clicks: 1 }, movesMs: 7800 },
  { id: 'draw', path: 'map/tashkent', focus: '.tool__map', block: 'nearest', durationMs: 16000, script: 'draw', movesMs: 15000 },
  { id: 'measure', path: 'map/tashkent', query: `area=${TOUR_AREA}&measure=cool_roofs`, focus: '.area-measure', open: true, durationMs: 10000, script: 'slider', movesMs: 9500 },
  { id: 'export', path: 'map/tashkent', focus: '.panel__foot', durationMs: 7000, script: 'export', movesMs: 4000 },
  { id: 'report', path: 'map/tashkent', query: 'report=1', durationMs: 7000, lead: { clicks: 1, scroll: true }, movesMs: 1000 },
  { id: 'check', path: 'method/tashkent', focus: '.station-check', durationMs: 9000, script: 'checks', lead: { clicks: 2, scroll: true }, movesMs: 5600 },
  { id: 'about', path: 'about/tashkent', durationMs: 6000, lead: { clicks: 1 }, movesMs: 1000 },
];

/** Where the end leaves the reader: the map, to carry on alone. */
export const TOUR_EXIT = 'map/tashkent';

/** The whole tour played on its own, ms: what a recording of it lasts, less the waits for pages to settle. */
export const TOUR_TOTAL_MS = TOUR.reduce((sum, stop) => sum + stop.durationMs, 0);

/** The 1-based step in a query string, or null when there is none or it is out of range. */
export function tourStep(search: string): number | null {
  const raw = new URLSearchParams(search).get('tour');
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= TOUR.length ? n : null;
}

/** Whether the address asks the tour to play on its own. */
export const tourAuto = (search: string): boolean => new URLSearchParams(search).get('auto') === '1';

/** The address of a step: its path, its own query, then `tour=<n>` and, when playing on its own, `auto=1`. */
export function tourHref(step: number, base: string, auto = false): string {
  const stop = TOUR[step - 1];
  const query = stop?.query ? `${stop.query}&` : '';
  return `${base}${stop?.path ?? ''}?${query}tour=${step}${auto ? '&auto=1' : ''}`;
}

/** How far a stop has played, 0–1, given the time it has run and its duration. */
export const tourProgress = (elapsedMs: number, durationMs: number): number => (durationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / durationMs)) : 1);
