import { describe, expect, it } from 'vitest';
import { cityToWarm } from './prefetch';

const ORIGIN = 'https://uzha.example';
const KNOWN = new Set(['tashkent', 'bukhara']);

describe('cityToWarm', () => {
  it('names the city a map, method or about link opens', () => {
    expect(cityToWarm('/map/bukhara', ORIGIN, '/', KNOWN, null)).toBe('bukhara');
    expect(cityToWarm('/method/tashkent#check', ORIGIN, '/', KNOWN, 'bukhara')).toBe('tashkent');
    expect(cityToWarm(`${ORIGIN}/about/bukhara?tour=3`, ORIGIN, '/', KNOWN, null)).toBe('bukhara');
  });

  it('skips the city already open, unknown cities and pages without a city', () => {
    expect(cityToWarm('/map/bukhara', ORIGIN, '/', KNOWN, 'bukhara')).toBeNull();
    expect(cityToWarm('/map/atlantis', ORIGIN, '/', KNOWN, null)).toBeNull();
    expect(cityToWarm('/uzbekistan', ORIGIN, '/', KNOWN, null)).toBeNull();
    expect(cityToWarm('/', ORIGIN, '/', KNOWN, null)).toBeNull();
  });

  it('skips other sites and honours the base path', () => {
    expect(cityToWarm('https://github.com/map/bukhara', ORIGIN, '/', KNOWN, null)).toBeNull();
    expect(cityToWarm('/uzha/map/bukhara', ORIGIN, '/uzha/', KNOWN, null)).toBe('bukhara');
  });
});
