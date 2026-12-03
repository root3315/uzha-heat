import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Whether every map on the page has settled: drawn, nothing loading, the camera still. The demo tour waits for it
 * before it says a stop is ready, so a recording never starts on a map half-way through a flight.
 */
const maps = new Set<MapLibreMap>();
const busy = new Set<MapLibreMap>();
/** Maps whose picture is mid-change (a layer being worked out and revealed), with how many changes hold each. */
const holds = new Map<MapLibreMap, number>();

/** True while a map scans or reveals a layer: the recorder keeps those moments though the stop is not settled. */
export function mapsScanning(): boolean {
  return holds.size > 0;
}

/** Tells the page (and the demo tour) when the first change starts and the last one ends. */
function announce(wasScanning: boolean): void {
  const scanning = mapsScanning();
  if (scanning !== wasScanning && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('uzha:scan', { detail: { scanning } }));
}

function dropHolds(map: MapLibreMap): void {
  const was = mapsScanning();
  holds.delete(map);
  announce(was);
}

/** Keeps a map unsettled until the returned release is called (once is enough; later calls do nothing). */
export function holdSettle(map: MapLibreMap): () => void {
  const was = mapsScanning();
  holds.set(map, (holds.get(map) ?? 0) + 1);
  announce(was);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (holds.get(map) ?? 1) - 1;
    if (left > 0) holds.set(map, left);
    else dropHolds(map);
  };
}

/** Maps that have put their heat on screen at least once; the loading veil over a map waits for it. */
const drawn = new WeakSet<MapLibreMap>();
const drawnListeners = new Set<(map: MapLibreMap) => void>();

/** The source whose first drawing counts as the map being drawn: the temperature bands. */
const HEAT_SOURCE = 'bands';

function markDrawn(map: MapLibreMap): void {
  if (drawn.has(map)) return;
  drawn.add(map);
  drawnListeners.forEach((listener) => listener(map));
}

/** Follows a map from the moment it is made until it is removed; a map whose page is gone stops counting too. */
export function watchSettle(map: MapLibreMap): void {
  maps.add(map);
  busy.add(map);
  const unsettle = () => busy.add(map);
  map.on('movestart', unsettle);
  map.on('dataloading', unsettle);
  map.on('idle', () => {
    busy.delete(map);
    markDrawn(map);
  });
  // The heat is in once its source is loaded and the next frame has drawn it; basemap tiles may still be coming.
  const onSource = (event: { sourceId?: string; isSourceLoaded?: boolean }) => {
    if (event.sourceId !== HEAT_SOURCE || !event.isSourceLoaded) return;
    map.off('sourcedata', onSource);
    map.once('render', () => markDrawn(map));
  };
  map.on('sourcedata', onSource);
  map.once('remove', () => {
    maps.delete(map);
    busy.delete(map);
    dropHolds(map);
  });
}

/** True when no map on the page is moving, loading or changing its picture; also when there is no map on the page. */
export function mapsSettled(): boolean {
  for (const map of maps) {
    if (!map.getContainer().isConnected) {
      maps.delete(map);
      busy.delete(map);
      dropHolds(map);
    } else if (busy.has(map) || holds.has(map)) return false;
  }
  return true;
}

/** The largest map on the page, the one a reader looks at: what the demo tour points at and flies over. */
export function mainMapOnPage(): MapLibreMap | null {
  let best: MapLibreMap | null = null;
  let bestArea = 0;
  for (const map of maps) {
    const container = map.getContainer();
    if (!container.isConnected) continue;
    const { width, height } = container.getBoundingClientRect();
    if (width * height > bestArea) {
      best = map;
      bestArea = width * height;
    }
  }
  return best;
}

/**
 * Calls `onDrawn` once a map inside `frame` has drawn its heat (at once if it already has). Returns the unsubscribe.
 */
export function whenMapDrawn(frame: Element, onDrawn: () => void): () => void {
  const inFrame = (map: MapLibreMap) => frame.contains(map.getContainer());
  for (const map of maps) {
    if (drawn.has(map) && inFrame(map)) {
      onDrawn();
      return () => undefined;
    }
  }
  const listener = (map: MapLibreMap) => {
    if (!inFrame(map)) return;
    drawnListeners.delete(listener);
    onDrawn();
  };
  drawnListeners.add(listener);
  return () => drawnListeners.delete(listener);
}
