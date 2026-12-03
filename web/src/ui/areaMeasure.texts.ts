import { texts } from '../i18n/locale';
import type { MeasureId } from '../domain/areaMeasures';
import type { LeverWords } from './ui.texts';

export const AREA_MEASURE_TEXTS = texts(
  {
    title: 'Try a measure here',
    hint: 'physics estimate',
    pick: 'Measure',
    unpublished: 'Measures can be tried only where the physics model is published (Tashkent for now): for this city it does not match the satellite well enough.',
    loading: 'Loading the physics of the city…',
    failed: 'The physics did not load. Close the block and open it again.',
    computing: (done: string, total: string) => `Solving the energy balance: ${done} of ${total} cells…`,
    noneSolved: 'The energy balance does not close in any cell of this area, so the model gives no number here.',
    nothing: 'This area has nothing this measure changes.',
    treated: 'Treated surfaces',
    area: 'Your area',
    city: 'Whole city',
    shares: (treated: string, city: string) =>
      `Treated: ${treated} of the area’s ground. The area holds ${city} of the city’s cells, so the city changes by its change times that share.`,
    solved: (solved: string, cells: string) => `${solved} of ${cells} cells solved; a cell whose energy balance does not close is left out.`,
    assumptionsTitle: 'Assumed',
    caveat:
      'Scenario estimate by the physics model: the weather of the Landsat days and the fitted parameters, each cell on its own, so a measure does not cool its neighbours. Surface temperature, not air.',
    dials: {
      cool_roofs: { label: 'Roof albedo', spoken: (v: string) => `roof albedo ${v}` },
      cool_pavements: { label: 'Road albedo', spoken: (v: string) => `road albedo ${v}` },
      green_roofs: { label: 'Roof area greened', spoken: (v: string) => `${v} of the roof area green` },
      permeable: { label: 'Squares and pavements made permeable', spoken: (v: string) => `${v} of squares and pavements permeable` },
      trees: { label: 'New tree canopy, share of the ground', spoken: (v: string) => `${v} of the ground under new canopy` },
      waste_heat: { label: 'Cut in human-made heat', spoken: (v: string) => `human-made heat cut by ${v}` },
    } as Record<MeasureId, LeverWords>,
    limits: {
      cool_roofs: (to: string) => `up to ${to}, a fresh white coating`,
      cool_pavements: (to: string) => `up to ${to}, light concrete`,
      green_roofs: (to: string) => `up to ${to}, every roof`,
      permeable: (to: string) => `up to ${to}, all of them; roads stay sealed`,
      trees: (to: string) => `up to ${to}, a dense planting`,
      waste_heat: (to: string) => `up to ${to}`,
    } as Record<MeasureId, (to: string) => string>,
  },
  {
    title: 'Попробовать меру здесь',
    hint: 'оценка по физике',
    pick: 'Мера',
    unpublished: 'Меры можно пробовать только там, где опубликована физическая модель (пока Ташкент): для этого города она недостаточно хорошо совпадает со спутником.',
    loading: 'Загружаю физику города…',
    failed: 'Физика не загрузилась. Закройте и откройте блок ещё раз.',
    computing: (done, total) => `Решаю баланс энергии: ${done} из ${total} клеток…`,
    noneSolved: 'Баланс энергии не сходится ни в одной клетке участка, поэтому модель не даёт числа.',
    nothing: 'На участке нет ничего, что эта мера меняет.',
    treated: 'Изменённые поверхности',
    area: 'Ваш участок',
    city: 'Весь город',
    shares: (treated, city) =>
      `Изменено ${treated} площади участка. На участок приходится ${city} клеток города, поэтому город меняется на изменение участка, умноженное на эту долю.`,
    solved: (solved, cells) => `Решено ${solved} из ${cells} клеток; клетка, где баланс энергии не сходится, не учитывается.`,
    assumptionsTitle: 'Допущения',
    caveat:
      'Оценка сценария по физической модели: погода дней съёмки Landsat и подобранные параметры, каждая клетка сама по себе, так что мера не охлаждает соседей. Температура поверхности, не воздуха.',
    dials: {
      cool_roofs: { label: 'Альбедо крыш', spoken: (v) => `альбедо крыш ${v}` },
      cool_pavements: { label: 'Альбедо дорог', spoken: (v) => `альбедо дорог ${v}` },
      green_roofs: { label: 'Озеленённая площадь крыш', spoken: (v) => `зелёные ${v} площади крыш` },
      permeable: { label: 'Проницаемые площадки и тротуары', spoken: (v) => `проницаемы ${v} площадок и тротуаров` },
      trees: { label: 'Новые кроны, доля земли', spoken: (v) => `${v} земли под новыми кронами` },
      waste_heat: { label: 'Сокращение тепла от людей', spoken: (v) => `тепло от людей сокращено на ${v}` },
    },
    limits: {
      cool_roofs: (to) => `до ${to}, как у свежего белого покрытия`,
      cool_pavements: (to) => `до ${to}, как у светлого бетона`,
      green_roofs: (to) => `до ${to}, все крыши`,
      permeable: (to) => `до ${to}, все; дороги остаются запечатанными`,
      trees: (to) => `до ${to}, густая посадка`,
      waste_heat: (to) => `до ${to}`,
    },
  },
);
