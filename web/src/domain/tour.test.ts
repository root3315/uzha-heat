import { describe, expect, it } from 'vitest';
import { areaProblem, selfIntersects } from './drawnArea';
import { readSharedArea, readSharedLayer } from './shareLink';
import { TOUR, TOUR_AREA, tourHref, tourStep } from './tour';

describe('tour', () => {
  it('reads the step from the query and refuses anything out of range', () => {
    expect(tourStep('?tour=2')).toBe(2);
    expect(tourStep('?place=1,2&tour=1')).toBe(1);
    expect(tourStep('?tour=0')).toBeNull();
    expect(tourStep(`?tour=${TOUR.length + 1}`)).toBeNull();
    expect(tourStep('?tour=x')).toBeNull();
    expect(tourStep('')).toBeNull();
  });

  it('builds the address of a stop', () => {
    expect(tourHref(1, '/')).toBe('/uzbekistan?tour=1');
    expect(tourHref(6, '/')).toBe('/method/tashkent?tour=6');
  });

  it('puts a stop’s own query before the step, and keeps the step readable', () => {
    const layers = tourHref(4, '/uzha/');
    expect(layers).toBe('/uzha/map/tashkent?layer=kStar&tour=4');
    expect(readSharedLayer(layers.split('?')[1] ?? '')).toBe('kStar');
    expect(tourStep(`?${layers.split('?')[1]}`)).toBe(4);
    const area = tourHref(5, '/');
    expect(readSharedLayer(`?${area.split('?')[1]}`)).toBe('lst');
    expect(readSharedArea(`?${area.split('?')[1]}`)).toHaveLength(5);
    expect(tourStep(`?${area.split('?')[1]}`)).toBe(5);
  });

  it('draws a valid area of a few kilometres for the area stop', () => {
    const corners = readSharedArea(`?area=${TOUR_AREA}`) ?? [];
    expect(corners.length).toBeGreaterThanOrEqual(4);
    expect(corners.length).toBeLessThanOrEqual(6);
    // Degrees to metres at Tashkent's latitude, as the drawing tool measures it.
    const metres = corners.map(([lon, lat]) => [lon * 111_320 * Math.cos((41.32 * Math.PI) / 180), lat * 110_574] as const);
    expect(selfIntersects(metres)).toBe(false);
    expect(areaProblem(metres, 200)).toBeNull();
    const xs = metres.map(([x]) => x);
    const across = Math.max(...xs) - Math.min(...xs);
    expect(across).toBeGreaterThan(2000);
    expect(across).toBeLessThan(3000);
  });
});
