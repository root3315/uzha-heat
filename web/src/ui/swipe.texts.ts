import { texts } from '../i18n/locale';

const NBSP = ' ';

export const SWIPE_TEXTS = texts(
  {
    /** The toggle on the map. */
    compare: 'Compare day and night',
    compareShort: 'Day | night',
    /** The bar, for a screen reader. */
    bar: 'Divider between the day surface, left, and the night surface, right',
    /** `hour`: local hour of the Landsat overpass. */
    day: (hour: number) => `Day ~${hour}:00, Landsat 100${NBSP}m`,
    night: `Night ~01:30, MODIS 1${NBSP}km`,
    coarser: 'Night pixels are 1 km: ten times coarser than the day.',
    ownScales: 'Each side has its own colour scale.',
  },
  {
    compare: 'Сравнить день и ночь',
    compareShort: 'День | ночь',
    bar: 'Граница между поверхностью днём (слева) и ночью (справа)',
    day: (hour) => `День ~${hour}:00, Landsat 100${NBSP}м`,
    night: `Ночь ~01:30, MODIS 1${NBSP}км`,
    coarser: 'Пиксели ночи 1 км: в десять раз крупнее дневных.',
    ownScales: 'У каждой стороны своя шкала цвета.',
  },
);
