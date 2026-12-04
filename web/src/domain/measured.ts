import type { Period } from '../data/contract';
import type { Locale } from '../i18n/locale';
import { periodText } from './dataTexts';
import { MEASURED_TEXTS } from './measured.texts';

const DATE_LOCALES: Record<Locale, string> = { en: 'en-GB', ru: 'ru-RU' };

/** A scene time as a calendar day, "28 August 2025"; the day of the overpass in UTC, as the satellite logs it. */
export function sceneDay(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(DATE_LOCALES[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(iso))
    .replace(/\s*г\.$/, '');
}

/** Where the map's temperatures come from and from which days: satellite passes, their period and the last one. */
export function measuredLine(period: Period, locale: Locale): string {
  const t = MEASURED_TEXTS[locale];
  const last = period.sceneTimes?.at(-1);
  return t.line(t.passes(period.lstScenes), periodText(period.label, locale), last ? sceneDay(last, locale) : null);
}
