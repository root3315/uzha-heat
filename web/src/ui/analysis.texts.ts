import { texts } from '../i18n/locale';
import { pluralEn } from '../i18n/plural';
import { genitive } from '../i18n/russian';

const NBSP = ' ';

/** The reader's analysis choices (app-spec 5, 8, 10): the statistic, the reference, the factors, the views and layers. */
export const ANALYSIS_TEXTS = texts(
  {
    statLabel: 'Statistic of the heat island',
    median: 'Median',
    mean: 'Average',
    /** The city's heat island under the figure. */
    island: 'Heat island',
    islandHow: (stat: 'median' | 'mean', city: string, inside: string, ring: string) =>
      `${stat === 'median' ? 'Median' : 'Average'} inside ${city}, ${inside}, minus the ${stat === 'median' ? 'median' : 'average'} of the ring around it, ${ring}: the same statistic on both sides.`,
    include: 'Include',
    includeLabel: 'Factor groups included in the attribution',
    /** Under the statistical causes. */
    leftStat: (groups: string, value: string) => `Left out: ${groups}. Their ${value} is counted as not explained.`,
    /** Under the physics chart. */
    leftPhysics: (groups: string, value: string) => `Left out: ${groups}. Their ${value} is counted in Other; the parts still add up to what Landsat observed.`,
    otherLeft: (value: string) => `${value}: the factor groups you left out.`,
    /** Your area: the reference. */
    useReference: 'Use as reference',
    useReferenceLabel: 'Draw your own reference area for this area’s heat island',
    clearReference: 'Back to the ring',
    drawingReference: 'Drawing the reference',
    referenceStart: (touch: boolean): string =>
      touch ? 'Tap the corners of the reference area: countryside at the same height, not water.' : 'Click the corners of the reference area: countryside at the same height, not water. Esc cancels.',
    referenceRing: (cells: string) => `Reference: the ring 0.5–2${NBSP}km outside the outline, ${cells} cells with a temperature.`,
    referenceDrawn: (cells: string) => `Reference: the area you drew, ${cells} cells with a temperature (cells of your area left out).`,
    islandHowArea: (stat: 'median' | 'mean', inside: string, reference: string) =>
      `${stat === 'median' ? 'Median' : 'Average'} inside, ${inside}, minus the ${stat === 'median' ? 'median' : 'average'} of the reference, ${reference}.`,
    islandNoneArea: (inside: number, reference: number) =>
      `Not stated: ${inside} ${pluralEn(inside, ['cell', 'cells'])} with a temperature inside and ${reference} in the reference; at least 10 are needed on each side.`,
    heightWarning: (gap: string) => `The reference lies ${gap}${NBSP}m from the area in median height: more than 100${NBSP}m, so height alone moves the surface temperature.`,
    builtWarning: (share: string) => `The reference is mostly built up (median ${share} built): it compares city with city, not with the countryside.`,
    /** The day surface: pixels or isotherms. */
    viewLabel: 'How the day surface is drawn',
    pixels: 'Pixels',
    isotherms: 'Isotherms',
    pixelsNote: `Pixels: each 200${NBSP}m cell as stored, nothing smoothed; blank where there is no clear reading. The isotherms are a smoothed reading of the same cells.`,
    isothermsNote: `Isotherms: a smoothed reading of the 200${NBSP}m cells; the smoothing adds no detail. Pixels shows the data as stored.`,
    /** The second layer. */
    onTop: 'On top',
    onTopLabel: 'Add a second layer on top',
    topHint: 'beside a layer lays it over the main one; press again to take it off.',
    nothingOnTop: 'Nothing on top',
    addOnTop: 'Add on top',
    swap: 'Swap',
    swapLabel: 'Swap the two layers',
    remove: 'Remove',
    removeLabel: 'Remove the top layer',
    topLines: 'Two temperature layers would mix their colours, so the top one is drawn as its class edges only, in its colours.',
  },
  {
    statLabel: 'Статистика острова тепла',
    median: 'Медиана',
    mean: 'Среднее',
    island: 'Остров тепла',
    islandHow: (stat, city, inside, ring) =>
      `${stat === 'median' ? 'Медиана' : 'Среднее'} в черте ${genitive(city)}, ${inside}, минус ${stat === 'median' ? 'медиана' : 'среднее'} кольца вокруг, ${ring}: с обеих сторон одна и та же статистика.`,
    include: 'Учитывать',
    includeLabel: 'Группы факторов в разборе',
    leftStat: (groups, value) => `Не учитываются: ${groups}. Их ${value} отнесены к необъяснённому.`,
    leftPhysics: (groups, value) => `Не учитываются: ${groups}. Их ${value} отнесены к «Прочему»; сумма по-прежнему равна тому, что видит Landsat.`,
    otherLeft: (value) => `${value}: группы факторов, которые вы исключили.`,
    useReference: 'Своё сравнение',
    useReferenceLabel: 'Нарисовать свой участок сравнения для острова тепла этого участка',
    clearReference: 'Вернуть кольцо',
    drawingReference: 'Рисую участок сравнения',
    referenceStart: (touch) =>
      touch
        ? 'Нажимайте на углы участка сравнения: окрестности на той же высоте, не вода.'
        : 'Щёлкайте по углам участка сравнения: окрестности на той же высоте, не вода. Esc отменяет.',
    referenceRing: (cells) => `Сравнение: кольцо 0,5–2${NBSP}км за контуром, клеток с температурой: ${cells}.`,
    referenceDrawn: (cells) => `Сравнение: нарисованный вами участок, клеток с температурой: ${cells} (клетки вашего участка не считаются).`,
    islandHowArea: (stat, inside, reference) =>
      `${stat === 'median' ? 'Медиана' : 'Среднее'} внутри, ${inside}, минус ${stat === 'median' ? 'медиана' : 'среднее'} участка сравнения, ${reference}.`,
    islandNoneArea: (inside, reference) =>
      `Не считаем: клеток с температурой внутри ${inside}, в участке сравнения ${reference}; нужно хотя бы 10 с каждой стороны.`,
    heightWarning: (gap) => `Участок сравнения отличается по медианной высоте на ${gap}${NBSP}м: больше 100${NBSP}м, и одна высота уже меняет температуру поверхности.`,
    builtWarning: (share) => `Участок сравнения в основном застроен (медиана ${share}): это сравнение города с городом, а не с окрестностями.`,
    viewLabel: 'Как показана поверхность днём',
    pixels: 'Пиксели',
    isotherms: 'Изотермы',
    pixelsNote: `Пиксели: каждая клетка 200${NBSP}м как она хранится, без сглаживания; пусто, где нет ясного снимка. Изотермы — сглаженное прочтение тех же клеток.`,
    isothermsNote: `Изотермы — сглаженное прочтение клеток 200${NBSP}м; сглаживание не добавляет деталей. «Пиксели» показывают данные как они хранятся.`,
    onTop: 'Сверху',
    onTopLabel: 'Добавить второй слой сверху',
    topHint: 'у слоя кладёт его поверх основного; нажмите ещё раз, чтобы убрать.',
    nothingOnTop: 'Ничего сверху',
    addOnTop: 'Добавить сверху',
    swap: 'Поменять',
    swapLabel: 'Поменять слои местами',
    remove: 'Убрать',
    removeLabel: 'Убрать верхний слой',
    topLines: 'Два температурных слоя смешали бы цвета, поэтому верхний показан только границами классов, в своих цветах.',
  },
);

