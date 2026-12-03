import type { LonLat } from '../domain/transect';

/** Buildings rise from the ground into the 3D view, eased out, while the camera settles. */
export const RISE_MS = 850;
/** Leaving 3D they sink back, eased in, before the layer goes. */
export const SINK_MS = 500;
/** With reduced motion there is no rise: the buildings, full height and coloured, fade in and out. */
export const FADE_MS = 200;
/** Fully drawn buildings: a little of the ground shows through. */
export const BUILDING_OPACITY = 0.95;
/** Basemap tiles come in bursts once the view is up: buildings are coloured once a burst settles. */
export const PAINT_BATCH_MS = 150;

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
export const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
export const easeInCubic = (t: number): number => clamp01(t) ** 3;

/** The rise `elapsed` ms into a move from `from` to `to` over `duration` ms. */
export function riseAt(elapsed: number, duration: number, from: number, to: number, easing: (t: number) => number): number {
  if (duration <= 0 || elapsed >= duration) return to;
  return from + (to - from) * easing(elapsed / duration);
}

/** How the buildings come in and go: a rise and a sink, or with reduced motion only a short fade. */
export interface BuildingMotion {
  riseMs: number;
  sinkMs: number;
  fadeMs: number;
}

export function buildingMotion(reduced: boolean): BuildingMotion {
  return reduced ? { riseMs: 0, sinkMs: 0, fadeMs: FADE_MS } : { riseMs: RISE_MS, sinkMs: SINK_MS, fadeMs: FADE_MS };
}

/**
 * When to colour the buildings of tiles that just arrived. While the 3D view is coming in, at the next frame: the
 * buildings are waiting, flat and transparent, for their colour. After that, a moment later, so a burst is coloured once.
 */
export function paintDelay(entering: boolean): number {
  return entering ? 0 : PAINT_BATCH_MS;
}

interface Clock {
  now(): number;
  request(step: () => void): number;
  cancel(handle: number): void;
}

const frames: Clock = {
  now: () => performance.now(),
  request: (step) => window.requestAnimationFrame(step),
  cancel: (handle) => window.cancelAnimationFrame(handle),
};

/**
 * The rise of all buildings, 0 flat to 1 full height, moved one step a frame. `apply` puts each value on the map; a new
 * move starts from wherever the last one was stopped, so leaving 3D halfway up sinks from there.
 */
export class Rise {
  value = 0;
  private handle = 0;
  private moving = false;

  constructor(
    private readonly apply: (value: number) => void,
    private readonly clock: Clock = frames,
  ) {}

  /** True while a move runs. */
  get running(): boolean {
    return this.moving;
  }

  to(target: number, duration: number, easing: (t: number) => number, done?: () => void): void {
    this.stop();
    const from = this.value;
    const start = this.clock.now();
    this.moving = true;
    const step = () => {
      const elapsed = this.clock.now() - start;
      this.value = riseAt(elapsed, duration, from, target, easing);
      this.apply(this.value);
      if (elapsed < duration) {
        this.handle = this.clock.request(step);
        return;
      }
      this.moving = false;
      done?.();
    };
    step();
  }

  /** Straight to a value, no move. */
  set(value: number): void {
    this.stop();
    this.value = value;
    this.apply(value);
  }

  stop(): void {
    this.clock.cancel(this.handle);
    this.moving = false;
  }
}

/** Web Mercator tile x, y at zoom `z`, fractional. */
function tileXY([lon, lat]: LonLat, z: number): [number, number] {
  const n = 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n];
}

/** The tiles at zoom `z` within `radius` tiles of a point: what a view centred there needs first. */
export function tilesAround(center: LonLat, z: number, radius: number): [number, number, number][] {
  const [x, y] = tileXY(center, z);
  const max = 2 ** z - 1;
  const out: [number, number, number][] = [];
  for (let ty = Math.max(0, Math.floor(y - radius)); ty <= Math.min(max, Math.floor(y + radius)); ty++) {
    for (let tx = Math.max(0, Math.floor(x - radius)); tx <= Math.min(max, Math.floor(x + radius)); tx++) out.push([z, tx, ty]);
  }
  return out;
}

/** A tile's URL from a TileJSON template. */
export const tileUrl = (template: string, [z, x, y]: [number, number, number]): string =>
  template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
