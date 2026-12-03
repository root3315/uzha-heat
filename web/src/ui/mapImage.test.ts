import { describe, expect, it } from 'vitest';
import { isothermLevels } from '../domain/isotherms';
import { mapCaption, mapImageKey, mapImageName, SITE, temperatureScale } from './mapImage';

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

describe('mapImageKey', () => {
  it('gives the temperature its palette steps, a tick on every join and the unit', () => {
    const scale = temperatureScale(isothermLevels(44));
    const key = mapImageKey('lst', scale, 'en');
    expect(key?.steps).toHaveLength(scale.thresholds.length + 1);
    expect(key?.steps.map((s) => s.colour)).toEqual(scale.colours);
    expect(key?.steps.every((s) => s.ink === null)).toBe(true);
    expect(key?.ticks).toEqual(scale.thresholds.map((t) => `${t}°`));
    expect(key?.unit).toBe('°C');
  });

  it('draws an ink layer in ink, darker step by step, in its own unit', () => {
    const scale = { thresholds: [100, 200], neutral: 1, major: [200], colours: [0, 1, 2], digits: 0 };
    const key = mapImageKey('rn', scale, 'ru');
    const inks = key?.steps.map((s) => s.ink ?? 0) ?? [];
    expect(inks[0]).toBeLessThan(inks[2] ?? 0);
    expect(key?.ticks).toEqual(['100', '200']);
    expect(key?.unit).toBe('Вт/м²');
  });

  it('leaves out ticks of a share past 0 or 1, and has no key before the scale is known', () => {
    const scale = { thresholds: [-0.1, 0.5, 1.1], neutral: 1, major: [], colours: [0, 1, 2, 3], digits: 1 };
    expect(mapImageKey('svf', scale, 'en')?.ticks).toEqual(['', '0.5', '']);
    expect(mapImageKey('night', null, 'en')).toBeNull();
  });
});
