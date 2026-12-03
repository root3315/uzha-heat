import { useEffect, useState } from 'react';

/**
 * One page: `/` opens on the story, `/map/<id>` opens on the tool part of the same page for that city,
 * `/method/<id>` is the full method, `/about` (or `/about/<id>`, to return to that city's map) explains the project.
 * Old `#/city/<id>` links still land on the tool.
 */
export type Route = { view: 'story' | 'tool' | 'method' | 'about' | 'country'; cityId: string | null };

const BASE = import.meta.env.BASE_URL;

/** A city id from the address; a broken escape (a link cut short) reads as no id, not as a crash at start. */
function decodeId(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function parseRoute(pathname: string, hash = '', base = '/'): Route {
  const legacy = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (legacy[0] === 'city' && legacy[1]) {
    return { view: legacy[2] === 'method' ? 'method' : 'tool', cityId: decodeId(legacy[1]) };
  }
  const path = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.replace(/^\//, '');
  const [first, id] = path.split('/').filter(Boolean);
  const cityId = id ? decodeId(id) : null;
  if (first === 'map') return { view: 'tool', cityId };
  if (first === 'method') return { view: 'method', cityId };
  if (first === 'about') return { view: 'about', cityId };
  if (first === 'uzbekistan') return { view: 'country', cityId: null };
  return { view: 'story', cityId: null };
}

export function toolHref(cityId: string, base = BASE): string {
  return `${base}map/${encodeURIComponent(cityId)}`;
}

export function methodHref(cityId: string, base = BASE): string {
  return `${base}method/${encodeURIComponent(cityId)}`;
}

export function countryHref(base = BASE): string {
  return `${base}uzbekistan`;
}

export function aboutHref(cityId: string | null, base = BASE): string {
  return cityId ? `${base}about/${encodeURIComponent(cityId)}` : `${base}about`;
}

const NAVIGATE = 'uzha:navigate';

const current = () => parseRoute(window.location.pathname, window.location.hash, BASE);

/** In-page navigation: a new history entry that remembers the address it came from, the route updated, no reload. */
export function navigate(href: string): void {
  window.history.pushState({ from: window.location.pathname + window.location.search }, '', href);
  window.dispatchEvent(new Event(NAVIGATE));
}

/** Correct the address in place: no new history entry, the route updated. */
export function redirect(href: string): void {
  window.history.replaceState(null, '', href);
  window.dispatchEvent(new Event(NAVIGATE));
}

/** The page this one was opened from inside the app, or null when it was opened directly. */
export function cameFrom(state: unknown = window.history.state, base = BASE): Route | null {
  const from = state && typeof state === 'object' && 'from' in state ? state.from : null;
  return typeof from === 'string' ? parseRoute(from.split('?')[0] ?? '', '', base) : null;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    const onChange = () => setRoute(current());
    window.addEventListener('popstate', onChange);
    window.addEventListener('hashchange', onChange);
    window.addEventListener(NAVIGATE, onChange);
    return () => {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener(NAVIGATE, onChange);
    };
  }, []);
  return route;
}

/** The query string as the last navigation left it; a page rewriting its own address in place does not count. */
export function useNavigatedSearch(): string {
  const [search, setSearch] = useState(() => window.location.search);
  useEffect(() => {
    const onChange = () => setSearch(window.location.search);
    window.addEventListener('popstate', onChange);
    window.addEventListener(NAVIGATE, onChange);
    return () => {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener(NAVIGATE, onChange);
    };
  }, []);
  return search;
}
