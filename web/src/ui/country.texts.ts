import { texts } from '../i18n/locale';

const NBSP = ' ';

/** The country view: every regional centre's heat island from MODIS. */
export const COUNTRY_TEXTS = texts(
  {
    title: 'Uzbekistan: heat islands of the regional centres',
    lead: (count: number, period: string) =>
      `How much hotter the surface of each city is than the land around it, by day and by night: ${count} cities, MODIS at 1${NBSP}km, ${period}.`,
    day: 'Day',
    night: 'Night',
    dayHint: (time: string) => `about ${time}`,
    nightHint: (time: string) => `about ${time}`,
    partLabel: 'Time of day',
    summary: (warmer: number, total: number, mean: string) => `${warmer} of ${total} cities are warmer than their surroundings; on average ${mean}.`,
    coolNote: 'Below zero by day: the bare desert around is hotter than the watered city. Dry regions often show this daytime cool island; at night the same cities are warmer than their ring.',
    rankLabel: 'Cities by heat island',
    open: 'Map 200 m',
    detailed: (cities: string) => `${cities} also open at 200 m, with causes and measures: the marks and rows with a link.`,
    weak: 'few pixels',
    missing: 'no value',
    surface: (part: string) => `Summer surface, ${part}`,
    legendNote: 'Surface temperature, not air. Colour shows the land itself; the heat island is the city against its own ring.',
    island: 'heat island',
    urban: 'city',
    ring: 'ring',
    pixels: (urban: number, ring: number) => `${urban} + ${ring} pixels of 1 km`,
    methodTitle: 'How the cities and rings were chosen',
    detailNote:
      'MODIS sees 1 km pixels, enough for the heat island of a city but not for its streets. Where the 200 m Landsat model reaches our quality bar, the city opens on its own map.',
    failed: 'The country data did not load.',
    loading: 'Loading the country',
    mapLabel: 'Map of Uzbekistan with the heat island of each regional centre',
    source: (product: string, border: string) => `${product}. Border: ${border}.`,
    regionalCentre: 'regional centre',
  },
  {
    title: 'Узбекистан: острова тепла областных центров',
    lead: (count, period) =>
      `Насколько поверхность каждого города горячее земли вокруг него, днём и ночью: ${count} городов, MODIS 1${NBSP}км, ${period}.`,
    day: 'День',
    night: 'Ночь',
    dayHint: (time) => `около ${time}`,
    nightHint: (time) => `около ${time}`,
    partLabel: 'Время суток',
    summary: (warmer, total, mean) => `${warmer} из ${total} городов теплее своих окрестностей; в среднем ${mean}.`,
    coolNote: 'Ниже нуля днём: голая пустыня вокруг горячее политого города. В сухих краях так бывает часто, это дневной остров прохлады; ночью те же города теплее своего кольца.',
    rankLabel: 'Города по острову тепла',
    open: 'Карта 200 м',
    detailed: (cities) => `${cities} открываются и на карте 200 м, с причинами и мерами: у этих меток и строк есть ссылка.`,
    weak: 'мало пикселей',
    missing: 'нет значения',
    surface: (part) => `Поверхность летом, ${part}`,
    legendNote: 'Температура поверхности, не воздуха. Цвет — сама земля; остров тепла — город против своего кольца.',
    island: 'остров тепла',
    urban: 'город',
    ring: 'кольцо',
    pixels: (urban, ring) => `${urban} + ${ring} пикселей по 1 км`,
    methodTitle: 'Как выбраны город и кольцо',
    detailNote:
      'MODIS видит пиксели 1 км: этого хватает на остров тепла города, но не на его улицы. Где модель Landsat 200 м проходит нашу планку качества, город открывается на своей карте.',
    failed: 'Данные по стране не загрузились.',
    loading: 'Загружаем страну',
    mapLabel: 'Карта Узбекистана с островом тепла каждого областного центра',
    source: (product, border) => `${product}. Граница: ${border}.`,
    regionalCentre: 'областной центр',
  },
);

const RU_MONTHS: Record<string, string> = {
  January: 'январь', February: 'февраль', March: 'март', April: 'апрель', May: 'май', June: 'июнь',
  July: 'июль', August: 'август', September: 'сентябрь', October: 'октябрь', November: 'ноябрь', December: 'декабрь',
};

/** The file's period ("June–August 2023–2025") in the page's language. */
export const periodWords = (period: string, locale: 'en' | 'ru'): string =>
  locale === 'en' ? period : period.replace(/[A-Z][a-z]+/g, (month) => RU_MONTHS[month] ?? month);
