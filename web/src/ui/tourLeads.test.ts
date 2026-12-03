import { describe, expect, it } from 'vitest';
import { TOUR } from '../domain/tour';
import { TOUR_LEADS } from './tourLeads';

describe('tour leads', () => {
  it('clicks exactly as many controls into each stop as the stop times for', () => {
    for (const stop of TOUR) expect(TOUR_LEADS[stop.id]?.length ?? 0).toBe(stop.lead?.clicks ?? 0);
    for (const id of Object.keys(TOUR_LEADS)) expect(TOUR.some((stop) => stop.id === id)).toBe(true);
  });

  it('scrolls to a control only where the stop times a scroll', () => {
    for (const stop of TOUR) expect((TOUR_LEADS[stop.id] ?? []).some((click) => click.scroll)).toBe(Boolean(stop.lead?.scroll));
  });
});
