import { describe, expect, it } from 'vitest';
import type { CitySummary } from '../data/contract';
import { cityOf, formatLonLat, normalize, parseCoordinates, ringCentre, searchPlaces, type PlaceCandidate } from './findPlace';

describe('parseCoordinates', () => {
  it('reads latitude first by default', () => {
    expect(parseCoordinates('41.31, 69.28')).toEqual([69.28, 41.31]);
    expect(parseCoordinates('41.31 69.28')).toEqual([69.28, 41.31]);
  });

  it('reads decimal commas', () => {
    expect(parseCoordinates('41,31; 69,28')).toEqual([69.28, 41.31]);
    expect(parseCoordinates('41,31 69,28')).toEqual([69.28, 41.31]);
  });

  it('follows hemisphere letters, in either order', () => {
    expect(parseCoordinates('69.28E 41.31N')).toEqual([69.28, 41.31]);
    expect(parseCoordinates('41.31° N, 69.28° E')).toEqual([69.28, 41.31]);
    expect(parseCoordinates('33.9 S, 18.4 E')).toEqual([18.4, -33.9]);
  });

  it('takes a first number above 90 as the longitude', () => {
    expect(parseCoordinates('139.7, 35.7')).toEqual([139.7, 35.7]);
  });

  it('refuses names and impossible values', () => {
    expect(parseCoordinates('Chilonzor')).toBeNull();
    expect(parseCoordinates('95, 200')).toBeNull();
    expect(parseCoordinates('41.31')).toBeNull();
  });
});

describe('searchPlaces', () => {
  const places: PlaceCandidate[] = [
    { name: 'Чиланзарский район', kind: 'district', point: [69.2, 41.28] },
    { name: 'Школа № 110 Чиланзар', kind: 'facility', point: [69.21, 41.27] },
    { name: "Mirzo Ulug'bek", kind: 'neighbourhood', point: [69.33, 41.33] },
    { name: 'Tashkent', kind: 'city', point: [69.28, 41.31], cityId: 'tashkent' },
  ];

  it('puts names that start with the query first', () => {
    expect(searchPlaces('чилан', places).map((p) => p.kind)).toEqual(['district', 'facility']);
  });

  it('ignores apostrophes and case', () => {
    expect(searchPlaces('ulugbek', places)[0]?.name).toBe("Mirzo Ulug'bek");
  });

  it('needs two letters', () => {
    expect(searchPlaces('t', places)).toEqual([]);
  });
});

describe('helpers', () => {
  it('normalizes ё and accents', () => {
    expect(normalize('Ёлка  Café')).toBe('елка cafe');
  });

  it('finds the city that holds a point, the current one first', () => {
    const city = (id: string, bbox: [number, number, number, number]) => ({ id, bbox }) as CitySummary;
    const cities = [city('a', [0, 0, 10, 10]), city('b', [5, 5, 15, 15])];
    expect(cityOf([7, 7], cities, 'b')?.id).toBe('b');
    expect(cityOf([12, 12], cities, 'a')?.id).toBe('b');
    expect(cityOf([20, 20], cities, 'a')).toBeNull();
  });

  it('centres a ring and prints coordinates', () => {
    expect(ringCentre([[0, 0], [2, 0], [2, 2], [0, 2]])).toEqual([1, 1]);
    expect(formatLonLat([69.2797, 41.3111])).toBe('41.3111° N, 69.2797° E');
  });
});
