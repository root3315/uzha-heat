import type { CountryCity, SideValue } from '../data/country';

export type DayPart = 'day' | 'night';

/** The cities by the heat island of the chosen part of the day, strongest first; cities without a value go last. */
export function ranking(cities: readonly CountryCity[], part: DayPart): CountryCity[] {
  const value = (c: CountryCity) => c[part]?.suhi ?? Number.NEGATIVE_INFINITY;
  return [...cities].sort((a, b) => value(b) - value(a) || a.nameEn.localeCompare(b.nameEn));
}

/** Palette step 0–6 for a heat island: 3 is about zero, warmer to the right, cooler to the left, 0.75° a step. */
export function suhiStep(suhi: number): number {
  return Math.max(0, Math.min(6, 3 + Math.round(suhi / 0.75)));
}

/** Half-width of the shared axis of the bars, °C: the strongest value either way, at least 1°. */
export function suhiScale(cities: readonly CountryCity[]): number {
  const values = cities.flatMap((c) => [c.day?.suhi, c.night?.suhi]).filter((v): v is number => v !== undefined);
  return Math.max(1, ...values.map(Math.abs)) * 1.05;
}

/** A value read with too few pixels on a side is marked as weak (app spec, section 4). */
export const WEAK_PIXELS = 10;
export const isWeak = (side: SideValue): boolean => side.urbanPixels < WEAK_PIXELS || side.ringPixels < WEAK_PIXELS;

/** Mean heat island over the cities that have one, and how many of them are warmer than their ring. */
export function summary(cities: readonly CountryCity[], part: DayPart): { mean: number | null; warmer: number; total: number } {
  const values = cities.flatMap((c) => {
    const side = c[part];
    return side ? [side.suhi] : [];
  });
  return {
    mean: values.length ? values.reduce((s, v) => s + v, 0) / values.length : null,
    warmer: values.filter((v) => v > 0).length,
    total: values.length,
  };
}
