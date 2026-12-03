import type { Map as MapLibreMap } from 'maplibre-gl';

/** How long the old picture takes to fade into the new one, ms: quick enough to feel like a switch, not a wait. */
const FADE_MS = 320;
/** The longest the old picture waits for the new one to be drawn before it fades anyway, ms. */
const HOLD_MAX_MS = 700;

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

/**
 * Freezes what the map shows now on a still picture laid over it, then fades that picture out, so whatever the caller
 * changes next (a layer, the ground, the day or night) dissolves in instead of popping. Call it right before the change.
 * Skipped while the camera moves (a still picture would trail the moving map) and for readers who ask for less motion.
 */
export function crossFade(map: MapLibreMap): void {
  if (reducedMotion() || map.isMoving() || !map.loaded()) return;
  const still = freezeMap(map);
  if (!still) return;
  let fade: Animation | null = null;
  const drop = () => still.remove();
  // The new data is laid out off the main thread: the picture holds until the map has drawn it, or a moment at most.
  const start = () => {
    if (fade || !still.isConnected) return;
    window.clearTimeout(timer);
    fade = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
    fade.onfinish = drop;
    fade.oncancel = drop;
  };
  const timer = window.setTimeout(start, HOLD_MAX_MS);
  map.once('idle', start);
  // A moved camera would leave the picture behind: drop it at once.
  map.once('movestart', () => {
    window.clearTimeout(timer);
    if (fade) fade.cancel();
    else drop();
  });
}
