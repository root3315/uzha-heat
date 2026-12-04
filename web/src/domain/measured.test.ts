import { describe, expect, it } from 'vitest';
import { measuredLine, sceneDay } from './measured';

const period = { label: 'июнь–август 2023–2025', lstScenes: 13, s2Scenes: 6, sceneTimes: ['2023-07-22T05:52:28Z', '2025-08-28T05:52:47Z'] };

describe('measuredLine', () => {
  it('names the satellite, the passes, the period and the last pass', () => {
    expect(measuredLine(period, 'en')).toBe('Real data: Landsat 8/9, 13 clear-sky passes, June–August 2023–2025; last pass 28 August 2025.');
    expect(measuredLine(period, 'ru')).toBe('Реальные данные: Landsat 8/9, 13 безоблачных пролётов, июнь–август 2023–2025; последний — 28 августа 2025.');
  });

  it('leaves the last pass out when the data has no scene times', () => {
    expect(measuredLine({ ...period, lstScenes: 2, sceneTimes: undefined }, 'ru')).toBe('Реальные данные: Landsat 8/9, 2 безоблачных пролёта, июнь–август 2023–2025.');
  });

  it('reads the day in UTC, as the satellite logs it', () => {
    expect(sceneDay('2025-08-28T23:30:00Z', 'en')).toBe('28 August 2025');
  });
});
