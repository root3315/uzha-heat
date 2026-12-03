/**
 * The demo tour: six stops for a seven-minute walk through the site, each an address and, where useful, the element
 * to bring into view. The step lives in the address (`?tour=3`), so a reload or a shared link resumes it.
 */

export interface TourStop {
  id: string;
  /** Path under the site's base, without the query. */
  path: string;
  /** What the stop opens on the page, as a query without `?`: a map layer, a drawn area. */
  query?: string;
  /** CSS selector of what to scroll into view once the page is there. */
  focus?: string;
  /** Where the element lands: at the top for a block of the panel, the least scroll for something on the map. */
  block?: 'start' | 'nearest';
  /** The element is a `<details>` the stop opens. */
  open?: boolean;
}

/**
 * A drawn area over the hot, dense west of Tashkent (Chilonzor and Uchtepa): about 2.5 km across, around cells near
 * 48 °C where the most people live, against a city mean near 44 °C (tashkent.json).
 */
export const TOUR_AREA = '69.1985,41.3304_69.1842,41.3226_69.1897,41.3100_69.2073,41.3100_69.2128,41.3226';

export const TOUR: readonly TourStop[] = [
  { id: 'country', path: 'uzbekistan' },
  { id: 'city', path: 'map/tashkent' },
  { id: 'physics', path: 'map/tashkent', focus: '.factors' },
  { id: 'layers', path: 'map/tashkent', query: 'layer=kStar', focus: '.layer-key', block: 'nearest' },
  { id: 'area', path: 'map/tashkent', query: `layer=lst&area=${TOUR_AREA}`, focus: '.area-measure', open: true },
  { id: 'check', path: 'method/tashkent', focus: '.model-check' },
];

/** Where the last stop leaves the reader: the map, to carry on alone. */
export const TOUR_EXIT = 'map/tashkent';

/** The 1-based step in a query string, or null when there is none or it is out of range. */
export function tourStep(search: string): number | null {
  const raw = new URLSearchParams(search).get('tour');
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= TOUR.length ? n : null;
}

/** The address of a step: its path, its own query, then `tour=<n>`. */
export function tourHref(step: number, base: string): string {
  const stop = TOUR[step - 1];
  const query = stop?.query ? `${stop.query}&` : '';
  return `${base}${stop?.path ?? ''}?${query}tour=${step}`;
}
