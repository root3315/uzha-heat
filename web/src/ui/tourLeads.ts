import { SCROLL_MS, type Point } from '../domain/demoCursor';
import { TOUR_PLACE } from '../domain/tour';
import type { LonLat } from '../domain/transect';
import { mainMapOnPage } from '../map/settle';
import { demoCursor, type CursorTarget } from './demoCursorApi';

/** Says whether the tour is still where it was; a lead stops as soon as it is not. */
type Alive = () => boolean;

/** One click of a lead: what to click, and whether the click is the control's own or only seen (a link the tour follows itself). */
export interface LeadClick {
  find: () => CursorTarget | null;
  /** The control's own click; false for a link, whose page the tour opens itself with its step in the address. */
  real: boolean;
  /** Scroll the control into view first, if it is off screen. */
  scroll?: boolean;
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** The first element for a selector that is drawn on the page (a phone and a wide screen each have their own copy). */
export function shown(selector: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const r = element.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return element;
  }
  return null;
}

/** Where a point of the city is on the screen, on the main map; null when it is off the map. */
export function onMap(point: LonLat): Point | null {
  const map = mainMapOnPage();
  if (!map) return null;
  const frame = map.getCanvas().getBoundingClientRect();
  const at = map.project(point);
  const x = frame.left + at.x;
  const y = frame.top + at.y;
  return x > frame.left + 4 && x < frame.right - 4 && y > frame.top + 4 && y < frame.bottom - 4 ? { x, y } : null;
}

/** An element whose text starts with one of the names (the page speaks English or Russian). */
const byText = (selector: string, names: readonly string[]): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((element) => names.some((name) => element.textContent?.trim().startsWith(name))) ?? null;

const placePoint = TOUR_PLACE.split(',').map(Number) as LonLat;

/** How the pointer brings the tour to each stop, by the stop's id: the controls it clicks on the page before. */
export const TOUR_LEADS: Record<string, readonly LeadClick[]> = {
  night: [{ find: () => shown('.country__parts button:nth-of-type(2)'), real: true }],
  city: [{ find: () => byText('.country-mark', ['Tashkent', 'Ташкент']), real: false }],
  place: [{ find: () => () => onMap(placePoint), real: true }],
  causes: [{ find: () => shown('[data-tour="causes"]'), real: true }],
  // Causes off again: the physics stop talks of the chart alone.
  physics: [{ find: () => shown('[data-tour="causes"][aria-pressed="true"]'), real: true }],
  layers: [
    { find: () => shown('.map-layers__button'), real: true },
    { find: () => document.querySelector<HTMLInputElement>('.map-layers__list input[value="kStar"]:not(:disabled)')?.closest('label') ?? null, real: true },
  ],
  passes: [
    { find: () => shown('.map-layers__button'), real: true },
    { find: () => document.querySelector<HTMLInputElement>('.map-layers__list input[value="pass"]:not(:disabled)')?.closest('label') ?? null, real: true },
  ],
  swipe: [{ find: () => shown('[data-tour="swipe"]'), real: true }],
  exposure: [{ find: () => shown('[data-tour="people"]'), real: true }],
  report: [{ find: () => shown('[data-tour="report"]'), real: true, scroll: true }],
  check: [
    { find: () => shown('.report__bar button:last-of-type'), real: true },
    { find: () => shown('[data-tour="method"]'), real: false, scroll: true },
  ],
  about: [{ find: () => shown('.bar__nav a[href*="about"]'), real: false }],
};

const inView = (element: Element) => {
  const r = element.getBoundingClientRect();
  return r.top >= 60 && r.bottom <= window.innerHeight - 20;
};

/**
 * Clicks the way into a stop, one control after another, while the tour is still on the stop before. Stops at the
 * first control that is not there: the tour then simply goes on, as it always has.
 */
export async function runLead(id: string, alive: Alive): Promise<void> {
  for (const click of TOUR_LEADS[id] ?? []) {
    if (!alive()) return;
    const target = click.find();
    if (!target) return;
    if (click.scroll && target instanceof Element && !inView(target)) {
      target.scrollIntoView({ behavior: demoCursor.active ? 'smooth' : 'auto', block: 'center' });
      if (demoCursor.active) await wait(SCROLL_MS);
      if (!alive()) return;
    }
    if (!(await demoCursor.click(target, { action: click.real ? undefined : null }))) return;
  }
}
