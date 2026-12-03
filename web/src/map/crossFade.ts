import type { Map as MapLibreMap } from 'maplibre-gl';

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * What the map shows now, on a still picture laid right over it; null when there is nothing to freeze (the map not
 * sized yet). The caller removes it.
 */
export function freezeMap(map: MapLibreMap): HTMLCanvasElement | null {
  const source = map.getCanvas();
  if (!source.width || !source.height) return null;
  const still = document.createElement('canvas');
  still.width = source.width;
  still.height = source.height;
  still.className = 'map-crossfade';
  still.setAttribute('aria-hidden', 'true');
  const context = still.getContext('2d');
  if (!context) return null;
  try {
    // Drawn now, the canvas still holds the frame on screen; the map's buffer is not kept between frames.
    map.redraw();
    context.drawImage(source, 0, 0);
  } catch {
    return null;
  }
  still.style.width = source.style.width || `${source.clientWidth}px`;
  still.style.height = source.style.height || `${source.clientHeight}px`;
  source.after(still);
  return still;
}
