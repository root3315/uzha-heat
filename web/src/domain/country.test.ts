import { describe, expect, it } from 'vitest';
import { parseCountry, type CountryCity } from '../data/country';
import { isWeak, ranking, suhiScale, suhiStep, summary } from './country';

const side = (suhi: number, pixels = 40) => ({ suhi, urban: 40 + suhi, ring: 40, urbanPixels: pixels, ringPixels: 200 });
const city = (id: string, day: number | null, night: number | null): CountryCity => ({
  id,
  name: id,
  nameEn: id,
  region: '',
  regionEn: '',
  center: [69, 41],
  regionalCentre: true,
  day: day === null ? null : side(day),
  night: night === null ? null : side(night),
  reason: null,
  detail: false,
});

describe('country', () => {
  const cities = [city('a', 1, 0.5), city('b', -2, 2), city('c', null, 1)];

  it('ranks by the chosen part of the day, missing values last', () => {
    expect(ranking(cities, 'day').map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(ranking(cities, 'night').map((c) => c.id)).toEqual(['b', 'c', 'a']);
  });

  it('maps a heat island onto the palette around the neutral middle', () => {
    expect(suhiStep(0)).toBe(3);
    expect(suhiStep(10)).toBe(6);
    expect(suhiStep(-10)).toBe(0);
  });

  it('scales the bars to the strongest value', () => {
    expect(suhiScale(cities)).toBeCloseTo(2.1, 6);
  });

  it('summarises only cities with a value', () => {
    expect(summary(cities, 'day')).toEqual({ mean: -0.5, warmer: 1, total: 2 });
  });

  it('flags values from few pixels', () => {
    expect(isWeak(side(1, 4))).toBe(true);
    expect(isWeak(side(1))).toBe(false);
  });

  it('parses leniently', () => {
    expect(parseCountry({ cities: [] })).toBeNull();
    const parsed = parseCountry({ cities: [{ id: 'x', name: 'X', center: [1, 2], day: { suhi: 1 } }, { id: 2 }] });
    expect(parsed?.cities).toHaveLength(1);
    expect(parsed?.cities[0]?.day).toBeNull();
  });
});
