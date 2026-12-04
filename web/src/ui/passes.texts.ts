import { texts } from '../i18n/locale';

export const PASSES_TEXTS = texts(
  {
    choose: 'Pass',
    chart: 'How alike each month is to the summer map',
    bar: (month: string, r: string, kept: string) => `${month}: r ${r}, ${kept} of the summer's hot spots still hot`,
    likeSummer: (r: string) => `Like the summer map: r ${r}.`,
    hotKept: (kept: string) => `${kept} of the summer's hottest cells are among this morning's hottest.`,
    mean: (mean: string, seen: string) => `City mean ${mean}, ${seen} of the cells seen.`,
    tryLines: 'Put "Day surface" on top to see the summer outlines over this morning.',
  },
  {
    choose: 'Пролёт',
    chart: 'Насколько каждый месяц похож на летнюю карту',
    bar: (month, r, kept) => `${month}: r ${r}, ${kept} летних горячих мест остаются горячими`,
    likeSummer: (r) => `Похоже на летнюю карту: r ${r}.`,
    hotKept: (kept) => `${kept} самых горячих летом участков — среди самых горячих этим утром.`,
    mean: (mean, seen) => `В среднем по городу ${mean}, видно ${seen} участков.`,
    tryLines: 'Положите сверху «Поверхность днём», чтобы увидеть летние контуры поверх этого утра.',
  },
);
