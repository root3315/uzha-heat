import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Whether every map on the page has settled: drawn, nothing loading, the camera still. The demo tour waits for it
 * before it says a stop is ready, so a recording never starts on a map half-way through a flight.
 */
const maps = new Set<MapLibreMap>();
const busy = new Set<MapLibreMap>();

/** Follows a map from the moment it is made until it is removed; a map whose page is gone stops counting too. */
export function watchSettle(map: MapLibreMap): void {
  maps.add(map);
  busy.add(map);
  const unsettle = () => busy.add(map);
  map.on('movestart', unsettle);
  map.on('dataloading', unsettle);
  map.on('idle', () => busy.delete(map));
  map.once('remove', () => {
    maps.delete(map);
    busy.delete(map);
  });
}

/** True when no map on the page is moving or loading; also when there is no map on the page. */
export function mapsSettled(): boolean {
  for (const map of maps) {
    if (!map.getContainer().isConnected) {
      maps.delete(map);
      busy.delete(map);
    } else if (busy.has(map)) return false;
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
