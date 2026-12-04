import { texts } from '../i18n/locale';
import { pluralEn, pluralRu } from '../i18n/plural';

export const MEASURED_TEXTS = texts(
  {
    passes: (n: number) => `${n} ${pluralEn(n, ['clear-sky pass', 'clear-sky passes'])}`,
    line: (passes: string, period: string, last: string | null) =>
      `Real data: Landsat 8/9, ${passes}, ${period}${last ? `; last pass ${last}` : ''}.`,
  },
  {
    passes: (n) => `${n} ${pluralRu(n, ['безоблачный пролёт', 'безоблачных пролёта', 'безоблачных пролётов'])}`,
    line: (passes, period, last) => `Реальные данные: Landsat 8/9, ${passes}, ${period}${last ? `; последний — ${last}` : ''}.`,
  },
);
