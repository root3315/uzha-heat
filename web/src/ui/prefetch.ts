import { parseRoute } from './routing';

/**
 * The city a link leads to, when following it would load one the page has not loaded yet: a map, method or about page
 * of a known city other than the current one. Null for anything else (other sites, the landing, the country page).
 */
export function cityToWarm(href: string, origin: string, base: string, known: ReadonlySet<string>, current: string | null): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origin).origin) return null;
  const { view, cityId } = parseRoute(url.pathname, url.hash, base);
  if (view !== 'tool' && view !== 'method' && view !== 'about') return null;
  return cityId && known.has(cityId) && cityId !== current ? cityId : null;
}
