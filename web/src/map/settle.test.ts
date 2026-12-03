import type { Map as MapLibreMap } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';
import { mapsSettled, watchSettle, whenMapDrawn } from './settle';

type Handler = (event?: unknown) => void;

/** Just enough of a MapLibre map: events it can be sent, and a container. */
function fakeMap(container: { isConnected: boolean }) {
  const handlers = new Map<string, Set<Handler>>();
  const on = (name: string, handler: Handler) => {
    const set = handlers.get(name) ?? new Set<Handler>();
    set.add(handler);
    handlers.set(name, set);
  };
  const off = (name: string, handler: Handler) => handlers.get(name)?.delete(handler);
  const map = {
    on,
    off,
    once: (name: string, handler: Handler) => {
      const once: Handler = (event) => {
        off(name, once);
        handler(event);
      };
      on(name, once);
    },
    getContainer: () => container,
  };
  const fire = (name: string, event?: unknown) => [...(handlers.get(name) ?? [])].forEach((handler) => handler(event));
  return { map: map as unknown as MapLibreMap, fire };
}

/** A frame that holds exactly the given containers. */
const frameOf = (...inside: object[]) => ({ contains: (node: unknown) => inside.includes(node as object) }) as unknown as Element;

describe('whenMapDrawn', () => {
  it('waits for the heat source to load and the next frame to draw it', () => {
    const container = { isConnected: true };
    const { map, fire } = fakeMap(container);
    watchSettle(map);
    const onDrawn = vi.fn();
    whenMapDrawn(frameOf(container), onDrawn);
    fire('sourcedata', { sourceId: 'omt', isSourceLoaded: true });
    fire('render');
    expect(onDrawn).not.toHaveBeenCalled();
    fire('sourcedata', { sourceId: 'bands', isSourceLoaded: true });
    expect(onDrawn).not.toHaveBeenCalled();
    fire('render');
    expect(onDrawn).toHaveBeenCalledTimes(1);
    fire('idle');
    expect(onDrawn).toHaveBeenCalledTimes(1);
    expect(mapsSettled()).toBe(true);
  });

  it('answers at once for a map already drawn, and ignores maps in other frames', () => {
    const mine = { isConnected: true };
    const other = { isConnected: true };
    const a = fakeMap(mine);
    const b = fakeMap(other);
    watchSettle(a.map);
    watchSettle(b.map);
    const onDrawn = vi.fn();
    const stop = whenMapDrawn(frameOf(mine), onDrawn);
    b.fire('idle');
    expect(onDrawn).not.toHaveBeenCalled();
    a.fire('idle');
    expect(onDrawn).toHaveBeenCalledTimes(1);
    stop();
    const again = vi.fn();
    whenMapDrawn(frameOf(mine), again);
    expect(again).toHaveBeenCalledTimes(1);
  });
});
