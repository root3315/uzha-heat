import { prewarm, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

// MapLibre resolves its worker relative to its own module URL, which breaks once Vite
// pre-bundles or fingerprints it. Point it at the worker file Vite ships as an asset.
setWorkerUrl(workerUrl);

/**
 * Start MapLibre's workers now, while a city still downloads: their script (half a megabyte) loads and compiles
 * before the map exists, so the map's first drawing does not wait for it. Safe to call more than once.
 */
export function warmMapWorkers(): void {
  try {
    prewarm();
  } catch {
    // No workers here (an old browser, a test): the map starts them itself when it is made.
  }
}
