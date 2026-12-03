import { texts } from '../i18n/locale';
import { pluralEn, pluralRu } from '../i18n/plural';

const NBSP = ' ';

export const AREA_TEXTS = texts(
  {
    tool: 'Draw area',
    toolOn: 'Drawing area',
    toolLabel: 'Draw your own area on the map',
    start: (touch: boolean): string => (touch ? 'Tap the map to place the corners of your area.' : 'Click the map to place the corners of your area. Esc cancels.'),
    more: (corners: number, touch: boolean) =>
      `${corners} ${pluralEn(corners, ['corner', 'corners'])}. ` +
      (corners < 3
        ? 'An area needs at least three.'
        : touch
          ? 'Tap the first corner or Finish to close it.'
          : 'Click the first corner or double-click to close it.'),
    finish: 'Finish',
    undo: 'Undo corner',
    cancel: 'Cancel',
    drawBar: 'Drawing an area',
    problem: {
      few: 'An area needs at least three corners.',
      crossing: 'The outline crosses itself. Undo a corner or put it elsewhere.',
      small: `The area is smaller than one 200${NBSP}m cell.`,
      edge: 'That edge would cross the outline, so the corner was not placed.',
      many: 'That is the most corners an area can have: close it.',
    },
    title: 'Your area',
    clear: 'Clear area',
    size: (km2: string, cells: string, valid: string, coverage: string) => `${km2}${NBSP}km² · ${cells} cells inside, ${valid} with a temperature · valid coverage ${coverage}`,
    coverageNote: `Coverage is the cells with a surface temperature over the cells the area spans (its area ÷ 0.04${NBSP}km²).`,
    noData: 'No cell with a surface temperature lies inside this area. Draw it over the city.',
    mean: 'Mean',
    median: 'Median',
    island: 'Heat island',
    weak: (valid: number) => `Only ${valid} ${pluralEn(valid, ['cell', 'cells'])} with a temperature: the figures are weak.`,
    islandHow: (inside: string, ring: string, cells: string) =>
      `Median inside, ${inside}, minus the median of ${cells} cells in a ring 0.5–2${NBSP}km outside the outline, ${ring}.`,
    islandNone: (inside: number, ring: number) =>
      `Not stated: ${inside} ${pluralEn(inside, ['cell', 'cells'])} with a temperature inside and ${ring} in the ring 0.5–2${NBSP}km outside; at least 10 are needed on each side.`,
    unavailable: 'n/a',
    factorsTitle: 'Here and over the city',
    here: 'here',
    city: 'city',
    factor: { ndvi: 'Greenery (NDVI)', tree: 'Tree cover', built: 'Built-up', albedo: 'Albedo' },
    causesTitle: 'What heats or cools it',
    causesNote: 'Statistical contributions of the city model (SHAP), the mean over the area’s cells, against the model’s typical cell: + warms, − cools. Not a physical balance.',
    surfaceNote: 'Surface temperature from Landsat, not the air temperature.',
  },
  {
    tool: 'Свой участок',
    toolOn: 'Рисую участок',
    toolLabel: 'Нарисовать свой участок на карте',
    start: (touch) => (touch ? 'Нажимайте на карту, чтобы поставить углы участка.' : 'Щёлкайте по карте, чтобы поставить углы участка. Esc отменяет.'),
    more: (corners, touch) =>
      `${corners} ${pluralRu(corners, ['угол', 'угла', 'углов'])}. ` +
      (corners < 3
        ? 'Нужно хотя бы три.'
        : touch
          ? 'Нажмите на первый угол или «Готово», чтобы замкнуть.'
          : 'Щёлкните по первому углу или дважды по карте, чтобы замкнуть.'),
    finish: 'Готово',
    undo: 'Убрать угол',
    cancel: 'Отмена',
    drawBar: 'Рисую участок',
    problem: {
      few: 'У участка должно быть хотя бы три угла.',
      crossing: 'Контур пересекает сам себя. Уберите угол или поставьте его в другом месте.',
      small: `Участок меньше одной клетки 200${NBSP}м.`,
      edge: 'Эта сторона пересекла бы контур, угол не поставлен.',
      many: 'Больше углов у участка быть не может: замкните его.',
    },
    title: 'Ваш участок',
    clear: 'Убрать участок',
    size: (km2, cells, valid, coverage) => `${km2}${NBSP}км² · клеток внутри: ${cells}, с температурой: ${valid} · покрытие данными ${coverage}`,
    coverageNote: `Покрытие — клетки с температурой поверхности от числа клеток, которые занимает участок (его площадь ÷ 0,04${NBSP}км²).`,
    noData: 'Внутри участка нет ни одной клетки с температурой поверхности. Нарисуйте его над городом.',
    mean: 'Среднее',
    median: 'Медиана',
    island: 'Остров тепла',
    weak: (valid) => `С температурой только ${valid} ${pluralRu(valid, ['клетка', 'клетки', 'клеток'])}: цифры ненадёжны.`,
    islandHow: (inside, ring, cells) => `Медиана внутри, ${inside}, минус медиана ${cells} клеток в кольце 0,5–2${NBSP}км за контуром, ${ring}.`,
    islandNone: (inside, ring) =>
      `Не считаем: клеток с температурой внутри ${inside}, в кольце 0,5–2${NBSP}км за контуром ${ring}; нужно хотя бы 10 с каждой стороны.`,
    unavailable: 'н/д',
    factorsTitle: 'Здесь и по городу',
    here: 'здесь',
    city: 'город',
    factor: { ndvi: 'Зелень (NDVI)', tree: 'Деревья', built: 'Застройка', albedo: 'Альбедо' },
    causesTitle: 'Что греет и что охлаждает',
    causesNote: 'Статистические вклады модели города (SHAP), среднее по клеткам участка, относительно типичной клетки модели: + греет, − охлаждает. Это не физический баланс.',
    surfaceNote: 'Температура поверхности по Landsat, не температура воздуха.',
  },
);
