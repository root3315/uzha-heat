import { describe, expect, it } from 'vitest';
import { mapCaption, mapImageName, SITE } from './mapImage';

describe('mapImageName', () => {
  it('names the city and the layer', () => {
    expect(mapImageName('tashkent', 'lst')).toBe('uzha-tashkent-lst.png');
    expect(mapImageName('andijan', 'kStar')).toBe('uzha-andijan-kstar.png');
  });

  it('keeps only characters every file system takes', () => {
    expect(mapImageName('../New York', 'a/b c')).toBe('uzha-new-york-a-b-c.png');
    expect(mapImageName('', '')).toBe('uzha-city-map.png');
  });
});

describe('mapCaption', () => {
  it('says the city, the layer with its unit, the period and the source', () => {
    const [first, second] = mapCaption('Tashkent', 'lst', 'June–August 2023–2025', 'en');
    expect(first).toBe('Tashkent · Surface temperature by day, °C');
    expect(second).toContain('Landsat 8–9');
    expect(second).toContain('June–August 2023–2025');
    expect(second.endsWith(SITE)).toBe(true);
  });

  it('adds the period to a model layer whose source does not name it', () => {
    const [first, second] = mapCaption('Ташкент', 'rn', 'июнь–август 2023–2025', 'ru');
    expect(first.startsWith('Ташкент · ')).toBe(true);
    expect(first.endsWith(', Вт/м²')).toBe(true);
    expect(second.startsWith('июнь–август 2023–2025 · ')).toBe(true);
  });

  it('names the period once for the satellite layers', () => {
    const [, second] = mapCaption('Bukhara', 'night', 'June–August 2023–2025', 'en');
    expect(second.split('June–August 2023–2025')).toHaveLength(2);
    expect(second).toContain('MODIS');
  });

  it('uses the ratio word for street depth', () => {
    expect(mapCaption('Tashkent', 'hw', 'June–August 2023–2025', 'en')[0]).toBe('Tashkent · Canyon height-to-width, H/W, ratio');
  });
});
