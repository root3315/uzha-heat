import { describe, expect, it } from 'vitest';
import { TOUR } from '../domain/tour';
import { TOUR_TEXTS } from './tour.texts';

describe('tour words', () => {
  it('has words for every stop in both languages, two sentences at most', () => {
    for (const locale of ['en', 'ru'] as const) {
      for (const stop of TOUR) {
        const words = TOUR_TEXTS[locale].stops[stop.id];
        expect(words?.title).toBeTruthy();
        const sentences = (words?.say ?? '').split(/[.!?…](?:\s|$)/).filter((s) => s.trim());
        expect(sentences.length).toBeGreaterThanOrEqual(1);
        expect(sentences.length).toBeLessThanOrEqual(2);
      }
    }
  });

});
