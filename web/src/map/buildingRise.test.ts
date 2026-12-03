import { describe, expect, it } from 'vitest';
import { PAINT_BATCH_MS, RISE_MS, Rise, buildingMotion, easeInCubic, easeOutCubic, paintDelay, riseAt, tilesAround, tileUrl } from './buildingRise';

/** A clock the test moves by hand, running each queued frame as it goes. */
function fakeClock() {
  let now = 0;
  let queued: (() => void) | null = null;
  return {
    clock: {
      now: () => now,
      request: (step: () => void) => {
        queued = step;
        return 1;
      },
      cancel: () => {
        queued = null;
      },
    },
    tick(ms: number) {
      now += ms;
      const step = queued;
      queued = null;
      step?.();
    },
  };
}

describe('rise timing', () => {
  it('eases out on the way up and in on the way down, ending exactly at the target', () => {
    expect(riseAt(0, 800, 0, 1, easeOutCubic)).toBe(0);
    expect(riseAt(400, 800, 0, 1, easeOutCubic)).toBeCloseTo(0.875);
    expect(riseAt(800, 800, 0, 1, easeOutCubic)).toBe(1);
    expect(riseAt(250, 500, 1, 0, easeInCubic)).toBeCloseTo(0.875);
    expect(riseAt(900, 800, 0, 1, easeOutCubic)).toBe(1);
  });

  it('jumps straight to the target with no duration', () => {
    expect(riseAt(0, 0, 0, 1, easeOutCubic)).toBe(1);
  });

  it('rises with motion, only fades with reduced motion', () => {
    expect(buildingMotion(false).riseMs).toBe(RISE_MS);
    expect(buildingMotion(true)).toMatchObject({ riseMs: 0, sinkMs: 0 });
    expect(buildingMotion(true).fadeMs).toBeGreaterThan(0);
  });

  it('colours tiles the frame they arrive while 3D comes in, in batches after', () => {
    expect(paintDelay(true)).toBe(0);
    expect(paintDelay(false)).toBe(PAINT_BATCH_MS);
  });
});

describe('Rise', () => {
  it('moves a frame at a time and reports each value', () => {
    const values: number[] = [];
    const { clock, tick } = fakeClock();
    const rise = new Rise((v) => values.push(v), clock);
    let done = false;
    rise.to(1, 800, easeOutCubic, () => (done = true));
    expect(values).toEqual([0]);
    tick(400);
    expect(rise.value).toBeCloseTo(0.875);
    expect(rise.running).toBe(true);
    tick(400);
    expect(rise.value).toBe(1);
    expect(done).toBe(true);
    expect(rise.running).toBe(false);
  });

  it('turns back from wherever it was stopped', () => {
    const { clock, tick } = fakeClock();
    const rise = new Rise(() => undefined, clock);
    rise.to(1, 800, easeOutCubic);
    tick(400);
    let sunk = false;
    rise.to(0, 500, easeInCubic, () => (sunk = true));
    expect(rise.value).toBeCloseTo(0.875);
    tick(500);
    expect(rise.value).toBe(0);
    expect(sunk).toBe(true);
  });
});

describe('tiles to prefetch', () => {
  it('takes the tile under the centre and its neighbours', () => {
    const tiles = tilesAround([69.24, 41.3], 13, 1);
    expect(tiles).toContainEqual([13, 5671, 3061]);
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles.length).toBeLessThanOrEqual(9);
    expect(tiles.every(([z]) => z === 13)).toBe(true);
  });

  it('fills a TileJSON template', () => {
    expect(tileUrl('https://t/{z}/{x}/{y}.pbf', [13, 5671, 3062])).toBe('https://t/13/5671/3062.pbf');
  });
});
