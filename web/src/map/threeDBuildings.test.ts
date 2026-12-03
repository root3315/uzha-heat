import type { Map as MapLibreMap } from 'maplibre-gl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDING_OPACITY, FADE_MS, RISE_MS, SINK_MS, buildingMotion } from './buildingRise';
import { LAYER, SOURCE } from './style';
import { ThreeDBuildings } from './threeDBuildings';

/** A map that keeps feature states, paint and layout as MapLibre would, without drawing. */
function fakeMap() {
  const states = new Map<string, Record<string, number>>();
  const paint = new Map<string, unknown>();
  const layout = new Map<string, unknown>();
  const setData = vi.fn();
  const key = (f: { source: string; id?: string | number }) => `${f.source}/${String(f.id)}`;
  const map = {
    setFeatureState: (f: { source: string; id?: string | number }, state: Record<string, number>) => states.set(key(f), { ...states.get(key(f)), ...state }),
    setPaintProperty: (layer: string, name: string, value: unknown) => paint.set(`${layer}.${name}`, value),
    setLayoutProperty: (layer: string, name: string, value: unknown) => layout.set(`${layer}.${name}`, value),
    getLayer: () => ({}),
    getSource: () => ({ setData }),
  };
  return {
    map: map as unknown as MapLibreMap,
    state: (source: string, id: string | number) => states.get(`${source}/${id}`),
    opacity: (layer: string) => paint.get(`${layer}.fill-extrusion-opacity`),
    visibility: (layer: string) => layout.get(`${layer}.visibility`),
    setData,
  };
}

/** Frames on the test's own clock. */
function fakeClock() {
  let now = 0;
  let queued: (() => void) | null = null;
  return {
    clock: {
      now: () => now,
      request: (step: () => void) => ((queued = step), 1),
      cancel: () => void (queued = null),
    },
    run(ms: number, frame = 16) {
      for (let t = 0; t < ms; t += frame) {
        now += frame;
        const step = queued;
        queued = null;
        step?.();
      }
    },
  };
}

function setup(reduced = false) {
  const fake = fakeMap();
  const time = fakeClock();
  const buildings = new ThreeDBuildings(fake.map, () => buildingMotion(reduced), time.clock);
  return { ...fake, ...time, buildings };
}

describe('ThreeDBuildings', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps the layers transparent until a coloured building is in, then raises it', () => {
    const { buildings, state, opacity, visibility, run } = setup();
    buildings.enter();
    expect(visibility(LAYER.buildings)).toBe('visible');
    expect(opacity(LAYER.buildings)).toBe(0);
    expect(buildings.entering).toBe(true);

    buildings.colour('a', 3);
    expect(state(SOURCE.basemap, 'a')).toEqual({ k: 3, r: 0 });
    buildings.start();
    expect(opacity(LAYER.buildings)).toBe(BUILDING_OPACITY);
    expect(buildings.entering).toBe(false);
    run(RISE_MS / 2);
    const halfway = state(SOURCE.basemap, 'a')?.r ?? 0;
    expect(halfway).toBeGreaterThan(0.5);
    expect(halfway).toBeLessThan(1);
    run(RISE_MS);
    expect(state(SOURCE.basemap, 'a')?.r).toBe(1);
  });

  it('never gives a rise to a building without a class, and draws a no-reading one in the shade', () => {
    const { buildings, state, run } = setup();
    buildings.enter();
    buildings.colour('none', -1);
    buildings.start();
    run(RISE_MS + 100);
    expect(state(SOURCE.basemap, 'none')).toEqual({ k: -1, r: 1 });
    expect(state(SOURCE.basemap, 'unseen')).toBeUndefined();
  });

  it('brings a building coloured after the rise in at full height', () => {
    const { buildings, state, run } = setup();
    buildings.enter();
    buildings.colour('a', 1);
    buildings.start();
    run(RISE_MS + 100);
    buildings.colour('late', 2);
    expect(state(SOURCE.basemap, 'late')).toEqual({ k: 2, r: 1 });
  });

  it('raises the file buildings when they take over, each by its index', () => {
    const { buildings, state, visibility, run } = setup();
    buildings.enter();
    buildings.fileData(3);
    buildings.useFile(true);
    buildings.start();
    run(RISE_MS + 100);
    expect(visibility(LAYER.buildingsFile)).toBe('visible');
    expect(visibility(LAYER.buildings)).toBe('none');
    expect([0, 1, 2].map((id) => state(SOURCE.buildings, id)?.r)).toEqual([1, 1, 1]);
  });

  it('sinks the buildings when 3D is left, then hides the layers and drops the file data', () => {
    const { buildings, state, visibility, setData, run } = setup();
    buildings.enter();
    buildings.colour('a', 4);
    buildings.start();
    run(RISE_MS + 100);
    buildings.leave();
    run(SINK_MS / 2);
    expect(visibility(LAYER.buildings)).toBe('visible');
    expect(state(SOURCE.basemap, 'a')?.r).toBeGreaterThan(0);
    run(SINK_MS);
    expect(state(SOURCE.basemap, 'a')?.r).toBe(0);
    expect(visibility(LAYER.buildings)).toBe('none');
    expect(setData).toHaveBeenCalled();
  });

  it('rises again from where it was when 3D comes back mid-sink, its buildings already coloured', () => {
    const { buildings, state, run } = setup();
    buildings.enter();
    buildings.colour('a', 4);
    buildings.start();
    run(RISE_MS + 100);
    buildings.leave();
    run(SINK_MS / 2);
    const low = state(SOURCE.basemap, 'a')?.r ?? 0;
    buildings.enter();
    run(32);
    expect(state(SOURCE.basemap, 'a')?.r).toBeGreaterThan(low);
    run(RISE_MS);
    expect(state(SOURCE.basemap, 'a')?.r).toBe(1);
  });

  it('with reduced motion puts the buildings up at once and only fades them', () => {
    const { buildings, state, opacity, visibility } = setup(true);
    buildings.enter();
    buildings.colour('a', 2);
    buildings.start();
    expect(state(SOURCE.basemap, 'a')?.r).toBe(1);
    expect(opacity(LAYER.buildings)).toBe(BUILDING_OPACITY);
    buildings.leave();
    expect(opacity(LAYER.buildings)).toBe(0);
    expect(visibility(LAYER.buildings)).toBe('visible');
    vi.advanceTimersByTime(FADE_MS);
    expect(visibility(LAYER.buildings)).toBe('none');
  });
});
