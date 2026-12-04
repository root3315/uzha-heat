import type { Map as MapLibreMap } from 'maplibre-gl';
import { CORNER_BEAT_MS, CORNER_GLIDE_MS, easeInOut, type Point } from '../domain/demoCursor';
import { TOUR_PLACE, TOUR_REFERENCE, tourAreaCorners, type TourScript } from '../domain/tour';
import type { LonLat } from '../domain/transect';
import { mainMapOnPage } from '../map/settle';
import { demoCursor } from './demoCursorApi';
import { prefersReducedMotion } from './hooks';
import { tourAction } from './tourActions';
import { onMap, shown } from './tourLeads';

/** Says whether the stop is still on screen; a script stops as soon as it is not. */
type Alive = () => boolean;

const wait = (ms: number, alive: Alive) =>
  new Promise<boolean>((resolve) => window.setTimeout(() => resolve(alive()), ms));

/** Waits for an element to appear, up to a few seconds; null if it does not or the stop is gone. */
async function element<T extends Element>(selector: string, alive: Alive, timeoutMs = 8000): Promise<T | null> {
  const started = performance.now();
  while (alive() && performance.now() - started < timeoutMs) {
    const found = document.querySelector<T>(selector);
    if (found) return found;
    await wait(100, alive);
  }
  return null;
}

/** Sets a field's value the way typing does, so React hears it. */
function setValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const lonLat = (pair: string) => pair.split(',').map(Number) as LonLat;

/** Chooses an option of a select the way a reader does, so React hears it. */
function setSelect(select: HTMLSelectElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

/** The pill of a two-way switch that is not pressed: the other choice. */
const otherChoice = (switchSelector: string) => shown(`${switchSelector} .segmented button:not([aria-pressed="true"])`);

const middle = (element: Element | null): Point | null => {
  if (!element?.isConnected) return null;
  const r = element.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** The hand runs over the hot west of the city and on to its centre: the readout answers for each cell under it. */
async function hover(alive: Alive) {
  if (!demoCursor.active || !(await wait(500, alive))) return;
  const [lon, lat] = lonLat(TOUR_PLACE);
  const path: LonLat[] = [
    [lon, lat],
    [lon + 0.035, lat + 0.005],
    [lon + 0.07, lat + 0.02],
  ];
  for (const point of path) {
    if (!alive() || !(await demoCursor.moveTo(() => onMap(point), { hover: true, ms: 1200 }))) return;
  }
  // The heat island by the average rather than the median: the figure under the city's answer moves.
  const average = otherChoice('.figure__island');
  if (average && alive()) await demoCursor.click(average);
  void demoCursor.park();
}

/** Types a name into the search, letter by letter, and takes the first suggestion. */
async function search(alive: Alive, words: { searchFor: string }) {
  const field = await element<HTMLInputElement>('.find__field', alive);
  if (!field || !(await wait(500, alive))) return;
  if (!(await demoCursor.click(field, { action: () => field.focus({ preventScroll: true }) }))) return;
  setValue(field, '');
  const letterMs = prefersReducedMotion() ? 0 : 120;
  for (let i = 1; i <= words.searchFor.length; i += 1) {
    if (!(await wait(letterMs, alive))) return;
    setValue(field, words.searchFor.slice(0, i));
  }
  if (!(await wait(1000, alive))) return;
  const option = shown('.find__option');
  if (option) await demoCursor.click(option);
  else field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  field.blur();
  void demoCursor.park();
}

/** The hand passes over a few cities of the country map, each answering with its own figure. */
async function marks(alive: Alive) {
  if (!demoCursor.active || !(await wait(500, alive))) return;
  const names = ['Nukus', 'Bukhara', 'Samarkand', 'Нукус', 'Бухара', 'Самарканд'];
  const found = [...document.querySelectorAll('.country-mark')].filter((mark) => names.some((name) => mark.textContent?.startsWith(name)));
  for (const mark of found.slice(0, 3)) {
    if (!alive() || !(await demoCursor.moveTo(mark, { hover: true, ms: 1000 })) || !(await wait(300, alive))) return;
  }
  void demoCursor.park();
}

/** Under the heat for a moment the satellite photo, then the land cover, then the map again. */
async function ground(alive: Alive) {
  if (!demoCursor.active || !(await wait(800, alive))) return;
  for (const selector of ['.map-ground--0', '.map-ground--1']) {
    const button = shown(selector);
    if (!button || !alive() || !(await demoCursor.click(button)) || !(await wait(1500, alive))) break;
  }
  const on = shown('.map-ground[aria-pressed="true"]');
  if (on) await demoCursor.click(on);
  void demoCursor.park();
}

/** A new section dragged across the hot west on the map, then back to the one through the hottest cells. */
async function section(alive: Alive) {
  if (!demoCursor.active || !(await wait(400, alive))) return;
  const start = shown('[data-tour="section"]');
  if (!start || !(await demoCursor.click(start))) return;
  const [lon, lat] = lonLat(TOUR_PLACE);
  const from: LonLat = [lon - 0.03, lat + 0.02];
  const to: LonLat = [lon + 0.08, lat - 0.015];
  if (!(await demoCursor.drag(() => onMap(from), () => onMap(to), 1200)) || !(await wait(800, alive))) return;
  const back = shown('[data-tour="hottest"]:not(:disabled)');
  if (back) await demoCursor.click(back);
  void demoCursor.park();
}

/** In "Who is most exposed", the district with the most people in the heat, opened on the map. */
async function rows(alive: Alive) {
  if (!demoCursor.active || !(await wait(500, alive))) return;
  const row = shown('.exposure-block .exposure__row--button');
  if (row && !(await demoCursor.click(row))) return;
  // The day surface as its 200 m squares rather than isotherms.
  const pixels = otherChoice('.map-layers');
  if (pixels && (await wait(600, alive))) await demoCursor.click(pixels);
  void demoCursor.park();
}

/** The orbit of the 3D stop: how long, and where the bearing, tilt and zoom end. */
const ORBIT_MS = 5000;
const ORBIT_BEARING = 60;
const ORBIT_PITCH = 54;
/**
 * The buildings are read in a square some 5 km across round the view's centre: from the 3D view's own height that square
 * is a patch in the middle of an empty city. The camera closes in on it, most of the way in the orbit's first half, so
 * the neighbourhood fills the frame.
 */
const ORBIT_ZOOM_IN = 1.1;
const ZOOM_SHARE = 0.45;
const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
/** The map tilts and flies to the hottest neighbourhood by itself on the 3D click, in 1.2 s. */
const TILT_MS = 1300;
/** Then a still moment, at most, for the buildings in view to load and take their colours before the camera moves on. */
const BUILDINGS_WAIT_MS = 1200;
const PAINT_MS = 250;
/** Back to the view before 3D once the map is flat again, ms. */
const BACK_MS = 1000;
/** The map lies flat this long after 3D is off, ms. */
const FLAT_MS = 800;

/** Waits until the map's tiles in view have loaded, or the time is up; false if the stop is gone. */
async function tilesLoaded(map: MapLibreMap, alive: Alive, timeoutMs: number): Promise<boolean> {
  const started = performance.now();
  while (!map.areTilesLoaded() && performance.now() - started < timeoutMs) if (!(await wait(100, alive))) return false;
  return wait(PAINT_MS, alive);
}

/** A slow orbit round the map's centre, eased from rest to rest, one camera step a frame. */
function orbit(map: MapLibreMap, alive: Alive): Promise<void> {
  const from = { bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom() };
  const started = performance.now();
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (!alive()) return resolve();
      const k = easeInOut((now - started) / ORBIT_MS);
      const closeIn = easeOut((now - started) / (ORBIT_MS * ZOOM_SHARE));
      map.jumpTo({
        bearing: from.bearing + (ORBIT_BEARING - from.bearing) * k,
        pitch: from.pitch + (ORBIT_PITCH - from.pitch) * k,
        zoom: from.zoom + ORBIT_ZOOM_IN * closeIn,
      });
      if (now - started < ORBIT_MS) window.requestAnimationFrame(step);
      else resolve();
    };
    window.requestAnimationFrame(step);
  });
}

/** 3D on, a slow flight round the hottest neighbourhood, and flat again; leaving early flattens it too. */
async function fly(alive: Alive) {
  const button = await element<HTMLButtonElement>('[data-tour="3d"]', alive);
  if (!button) return;
  const flatten = () => {
    if (button.isConnected && button.getAttribute('aria-pressed') === 'true') button.click();
  };
  if (!alive()) return flatten();
  // Where the camera was before 3D: the orbit closes in, and the stops after it want the whole city again.
  const startMap = mainMapOnPage();
  const before = startMap ? { center: startMap.getCenter(), zoom: startMap.getZoom() } : null;
  if (button.getAttribute('aria-pressed') !== 'true' && !(await demoCursor.click(button))) return flatten();
  void demoCursor.park();
  if (!(await wait(TILT_MS, alive))) return flatten();
  const map = mainMapOnPage();
  if (map && demoCursor.active) {
    if (!(await tilesLoaded(map, alive, BUILDINGS_WAIT_MS))) return flatten();
    await orbit(map, alive);
  }
  else await wait(ORBIT_MS, alive);
  if (!alive()) return flatten();
  if (!(await demoCursor.click(button))) return flatten();
  void demoCursor.park();
  if (map && before && demoCursor.active && (await wait(FLAT_MS, alive))) map.easeTo({ ...before, duration: BACK_MS });
}

/** Opens the note under the physics chart that says what Other holds. */
async function other(alive: Alive) {
  const details = await element<HTMLDetailsElement>('.factors__other', alive);
  if (!details || !(await wait(demoCursor.active ? 500 : 4500, alive))) return;
  const summary = details.querySelector('summary');
  if (!details.open) await demoCursor.click(summary ?? details, { action: () => (details.open = true) });
  details.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
  // One factor group left out: its share moves into Other, which grows.
  const toggles = demoCursor.active ? document.querySelector<HTMLDetailsElement>('.factors .toggles') : null;
  const toggleSummary = toggles?.querySelector('summary');
  if (toggles && toggleSummary && alive() && (await demoCursor.click(toggleSummary))) {
    const box = toggles.querySelector('input[type="checkbox"]:checked');
    if (box && alive()) await demoCursor.click(box.closest('label') ?? box);
    // Down to Other, grown by what the group held.
    details.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  void demoCursor.park();
}

/** Opens the Layers menu, runs down its list so it is seen, then closes it. */
async function menu(alive: Alive) {
  const button = await element<HTMLButtonElement>('.map-layers button[aria-expanded]', alive);
  if (!button || !(await wait(600, alive))) return;
  if (button.getAttribute('aria-expanded') !== 'true') await demoCursor.click(button);
  if (demoCursor.active) {
    const items = [...document.querySelectorAll('.map-layers__item')].slice(0, 3);
    for (const item of items) if (!(await demoCursor.moveTo(item, { hover: true, ms: 600 }))) return;
    // The night surface on top of the sunlight absorbed, then the two swapped.
    const top = document.querySelector<HTMLSelectElement>('.map-layers__top select');
    if (top && [...top.options].some((option) => option.value === 'night')) {
      if (!(await demoCursor.click(top, { action: () => setSelect(top, 'night') })) || !(await wait(1000, alive))) return;
    }
  } else if (!(await wait(4500, alive))) return;
  if (button.isConnected && button.getAttribute('aria-expanded') === 'true') await demoCursor.click(button);
  const swap = demoCursor.active ? shown('.layer-key__actions button') : null;
  if (swap && alive()) await demoCursor.click(swap);
  void demoCursor.park();
}

/** Through the Landsat passes: the month most like the summer map, the one least like it, and back to the latest. */
async function passes(alive: Alive) {
  if (!demoCursor.active || !(await wait(600, alive))) return;
  const bars = [...document.querySelectorAll<HTMLButtonElement>('.pass-picker__bar')];
  const height = (bar: HTMLButtonElement) => Number.parseFloat((bar.firstElementChild as HTMLElement | null)?.style.height ?? '0');
  const latest = bars.at(-1);
  if (!latest) return;
  const most = bars.reduce((a, b) => (height(b) > height(a) ? b : a));
  const least = bars.reduce((a, b) => (height(b) < height(a) ? b : a));
  for (const bar of [most, least, latest]) {
    if (!alive() || !(await demoCursor.click(bar)) || !(await wait(1200, alive))) return;
  }
  void demoCursor.park();
}

/** Takes the day and night bar by its grip and slides it through a few stops, the hand going with it. */
async function swipe(alive: Alive) {
  if (!(await wait(600, alive))) return;
  const stepMs = prefersReducedMotion() ? 1 : 1650;
  const to = [28, 74, 50];
  const grip = () => middle(shown('.swipe__grip') ?? shown('.swipe__bar'));
  if (demoCursor.active && !(await demoCursor.moveTo(grip))) return;
  if (!alive()) return;
  tourAction('swipe', { to, stepMs });
  await demoCursor.follow(grip, stepMs * to.length + 200);
  if (alive()) void demoCursor.park();
}

/** Where the drawing tool is framed: the area with room round it, and below the drawing bar at the map's top. */
const FRAME_PADDING_PX = { top: 180, bottom: 60, left: 90, right: 90 };
const CAMERA_MS = 1000;

/** The Draw area button, then the area's corners one by one on the map, then Finish: as a reader draws it. */
async function draw(alive: Alive) {
  const corners = tourAreaCorners();
  if (!demoCursor.active) {
    if (await wait(600, alive)) tourAction('draw', { corners, stepMs: prefersReducedMotion() ? 1 : 750 });
    return;
  }
  const button = shown('[data-tour="area"]');
  const map = mainMapOnPage();
  if (!button || !map || !alive()) return;
  if (!(await demoCursor.click(button))) return;
  // Framed with the reference in the countryside to its west, drawn next.
  const lons = [...corners, ...TOUR_REFERENCE].map(([lon]) => lon);
  const lats = [...corners, ...TOUR_REFERENCE].map(([, lat]) => lat);
  map.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], { padding: FRAME_PADDING_PX, duration: CAMERA_MS, easing: easeInOut });
  // The hand sets off for the first corner as the camera settles, following it there.
  if (!(await wait(CAMERA_MS * 0.7, alive))) return;
  if (!(await drawCorners(corners, alive))) return;
  // Measured against an own reference instead of the ring: Use as reference, three corners, Finish.
  const useReference = await element<HTMLElement>('.area__reference > button', alive, 3000);
  if (!useReference || !alive()) return;
  useReference.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (!(await demoCursor.click(useReference)) || !(await drawCorners(TOUR_REFERENCE, alive))) return;
  void demoCursor.park();
}

/** Clicks the corners of a shape on the map, then Finish. */
async function drawCorners(corners: readonly LonLat[], alive: Alive): Promise<boolean> {
  for (const corner of corners) {
    if (!alive() || !(await demoCursor.click(() => onMap(corner), { hover: true, ms: CORNER_GLIDE_MS, beatMs: CORNER_BEAT_MS }))) return false;
  }
  const finish = shown('.map-draw .pill--ink');
  return Boolean(finish && alive() && (await demoCursor.click(finish)));
}

/** Where a range input's thumb is for its value, on the screen. */
function thumbOf(input: HTMLInputElement): Point | null {
  if (!input.isConnected) return null;
  const r = input.getBoundingClientRect();
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const share = max > min ? (Number(input.value) - min) / (max - min) : 0;
  const thumb = Math.min(r.height, 18);
  return { x: r.left + thumb / 2 + share * (r.width - thumb), y: r.top + r.height / 2 };
}

/** Once the first result is in, drags the measure's slider to its far end in a few quick steps, the hand on the thumb. */
async function slider(alive: Alive) {
  const input = await element<HTMLInputElement>('#area-measure-dial', alive, 12000);
  if (!input || !(await element('.area-measure .area__figures', alive, 12000)) || !(await wait(1000, alive))) return;
  const max = Number(input.max);
  const at = Number(input.value);
  const steps = demoCursor.active ? 8 : 4;
  const stepMs = prefersReducedMotion() ? 0 : demoCursor.active ? 200 : 180;
  if (demoCursor.active && !(await demoCursor.moveTo(() => thumbOf(input)))) return;
  const held = demoCursor.follow(() => thumbOf(input), steps * stepMs + 300);
  for (let i = 1; i <= steps; i += 1) {
    if (!(await wait(stepMs, alive)) || !input.isConnected) return;
    setValue(input, String(Math.round(at + (max - at) * easeInOut(i / steps))));
  }
  await held;
  if (alive()) void demoCursor.park();
}

/** The hand passes over the export buttons, one by one, without pressing: what each would download. */
async function exportButtons(alive: Alive) {
  if (!demoCursor.active || !(await wait(400, alive))) return;
  for (const button of document.querySelectorAll('.panel__export-buttons button')) {
    if (!alive() || !(await demoCursor.moveTo(button, { hover: true, ms: 850 })) || !(await wait(150, alive))) return;
  }
  void demoCursor.park();
}

/** From the weather station's check down to the physics model against the satellite, with the same soft ring. */
async function checks(alive: Alive) {
  const figure = await element<HTMLElement>('.model-check', alive);
  if (!figure || !(await wait(4500, alive))) return;
  figure.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  figure.classList.add('is-toured');
  window.setTimeout(() => figure.classList.remove('is-toured'), 2600);
}

const SCRIPTS: Record<TourScript, (alive: Alive, words: { searchFor: string }) => Promise<void>> = {
  marks,
  hover,
  search,
  ground,
  section,
  rows,
  fly,
  other,
  menu,
  passes,
  swipe,
  draw,
  slider,
  export: exportButtons,
  checks,
};

/** Runs a stop's move once its page has settled. */
export function runTourScript(script: TourScript, alive: Alive, words: { searchFor: string }): Promise<void> {
  return SCRIPTS[script](alive, words);
}
