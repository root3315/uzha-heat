import { describe, expect, it } from 'vitest';
import { leadMs } from './demoCursor';
import { areaProblem, selfIntersects } from './drawnArea';
import { readSharedArea, readSharedLayer, readSharedMeasure, readSharedPanels, readSharedPart, readSharedView } from './shareLink';
import { TOUR, TOUR_AREA, TOUR_PLACE, TOUR_REFERENCE, TOUR_TOTAL_MS, tourAreaCorners, tourAuto, tourHref, tourProgress, tourStep } from './tour';

const queryOf = (href: string) => `?${href.split('?')[1] ?? ''}`;
const stepOf = (id: string) => TOUR.findIndex((stop) => stop.id === id) + 1;

describe('tour', () => {
  it('reads the step from the query and refuses anything out of range', () => {
    expect(tourStep('?tour=2')).toBe(2);
    expect(tourStep('?place=1,2&tour=1')).toBe(1);
    expect(tourStep('?tour=0')).toBeNull();
    expect(tourStep(`?tour=${TOUR.length + 1}`)).toBeNull();
    expect(tourStep('?tour=x')).toBeNull();
    expect(tourStep('')).toBeNull();
  });

  it('builds the address of a stop, playing on its own or not', () => {
    expect(tourHref(1, '/')).toBe('/uzbekistan?tour=1');
    expect(tourHref(1, '/', true)).toBe('/uzbekistan?tour=1&auto=1');
    expect(tourAuto(queryOf(tourHref(3, '/', true)))).toBe(true);
    expect(tourAuto(queryOf(tourHref(3, '/')))).toBe(false);
    expect(tourHref(stepOf('check'), '/')).toBe(`/method/tashkent?tour=${stepOf('check')}`);
  });

  it('has a dozen or more stops with unique ids, covering the whole site', () => {
    expect(TOUR.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TOUR.map((s) => s.id)).size).toBe(TOUR.length);
    const paths = new Set(TOUR.map((s) => s.path.split('/')[0]));
    expect([...paths].sort()).toEqual(['about', 'map', 'method', 'uzbekistan']);
  });

  it('plays on its own in under three minutes with the cards, each stop 6–16 s', () => {
    for (const stop of TOUR) {
      expect(stop.durationMs).toBeGreaterThanOrEqual(6000);
      expect(stop.durationMs).toBeLessThanOrEqual(16000);
    }
    // The stops' own time; waits for pages to settle add a moment each, for a video of about three minutes.
    expect(TOUR_TOTAL_MS).toBeGreaterThanOrEqual(140_000);
    expect(TOUR_TOTAL_MS).toBeLessThanOrEqual(180_000);
  });

  it('leaves room in each stop for its own moves and the pointer’s way into the next', () => {
    TOUR.forEach((stop, i) => {
      const next = TOUR[i + 1];
      expect((stop.movesMs ?? 0) + leadMs(next?.lead)).toBeLessThanOrEqual(stop.durationMs);
    });
    // The first stop is where the tour starts: nothing leads into it.
    expect(TOUR[0]?.lead).toBeUndefined();
  });

  it('opens on each stop exactly the state it talks about', () => {
    const at = (id: string) => queryOf(tourHref(stepOf(id), '/uzha/'));
    expect(readSharedPart(at('country'))).toBe('day');
    expect(readSharedPart(at('night'))).toBe('night');
    expect(readSharedView(at('place')).place).toEqual(TOUR_PLACE.split(',').map(Number));
    expect(readSharedPanels(at('causes')).causes).toBe(true);
    expect(readSharedLayer(at('layers'))).toBe('kStar');
    expect(readSharedPanels(at('swipe')).swipe).toBe(true);
    expect(readSharedPanels(at('exposure')).people).toBe(true);
    expect(readSharedArea(at('measure'))).toHaveLength(5);
    expect(readSharedMeasure(at('measure'))).toBe('cool_roofs');
    expect(readSharedPanels(at('report')).report).toBe(true);
    // A stop says nothing of what it does not show, so moving on closes what the last one opened.
    expect(readSharedPanels(at('physics'))).toEqual({ causes: false, people: false, swipe: false, report: false });
    for (const stop of TOUR) expect(tourStep(at(stop.id))).toBe(stepOf(stop.id));
  });

  it('draws a valid reference outside the city, west of the area', () => {
    const metres = TOUR_REFERENCE.map(([lon, lat]) => [lon * 111_320 * Math.cos((41.32 * Math.PI) / 180), lat * 110_574] as const);
    expect(selfIntersects(metres)).toBe(false);
    expect(areaProblem(metres, 200)).toBeNull();
    // West of the city line, which runs near 69.138° E at these latitudes.
    for (const [lon] of TOUR_REFERENCE) expect(lon).toBeLessThan(69.135);
  });

  it('measures progress within a stop', () => {
    expect(tourProgress(0, 10000)).toBe(0);
    expect(tourProgress(5000, 10000)).toBe(0.5);
    expect(tourProgress(20000, 10000)).toBe(1);
    expect(tourProgress(-5, 10000)).toBe(0);
  });

  it('draws a valid area of a few kilometres for the area stops', () => {
    const corners = readSharedArea(`?area=${TOUR_AREA}`) ?? [];
    expect(tourAreaCorners()).toEqual(corners);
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
