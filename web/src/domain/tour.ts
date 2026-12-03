/**
 * The demo tour: six stops for a seven-minute walk through the site, each an address and, where useful, the element
 * to bring into view. The step lives in the address (`?tour=3`), so a reload or a shared link resumes it.
 */

export interface TourStop {
  id: string;
  /** Path under the site's base, without the query. */
  path: string;
  /** CSS selector of what to scroll into view once the page is there. */
  focus?: string;
}

export const TOUR: readonly TourStop[] = [
  { id: 'country', path: 'uzbekistan' },
  { id: 'city', path: 'map/tashkent' },
  { id: 'physics', path: 'map/tashkent', focus: '.factors' },
  { id: 'layers', path: 'map/tashkent', focus: '.map-layers' },
  { id: 'area', path: 'map/tashkent', focus: '.tool__section' },
  { id: 'check', path: 'method/tashkent', focus: '.model-check' },
];

/** The 1-based step in a query string, or null when there is none or it is out of range. */
export function tourStep(search: string): number | null {
  const raw = new URLSearchParams(search).get('tour');
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= TOUR.length ? n : null;
}

/** The address of a step: its path with `tour=<n>`. */
export const tourHref = (step: number, base: string): string => `${base}${TOUR[step - 1]?.path ?? ''}?tour=${step}`;
