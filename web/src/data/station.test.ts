import { describe, expect, it } from 'vitest';
import { parseStation } from './station';

const c = { n: 20, era5: 31.8, station: 32.9, bias: -1.1, mae: 1.5 };

describe('parseStation', () => {
  it('reads the comparisons and keeps a missing one as null', () => {
    const s = parseStation({ city: 'tashkent', station: { id: '38457', name: 'Tashkent', elevationM: 489 }, overpass: { airC: c, windMs: { n: 1 } }, summer: { airC: c } });
    expect(s?.overpass.airC?.bias).toBe(-1.1);
    expect(s?.overpass.windMs).toBeNull();
    expect(s?.station.nameRu).toBe('Tashkent');
  });

  it('refuses a file without a station', () => {
    expect(parseStation({ city: 'x', overpass: {}, summer: {} })).toBeNull();
  });
});
