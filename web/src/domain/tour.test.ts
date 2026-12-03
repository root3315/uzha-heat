import { describe, expect, it } from 'vitest';
import { TOUR, tourHref, tourStep } from './tour';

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
});
