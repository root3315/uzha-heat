import { genitive } from '../i18n/russian';
import { texts } from '../i18n/locale';

const NBSP = ' ';

/** The physics factor chart in the panel (theory Eq. 54–63). */
export const PHYSICS_FACTOR_TEXTS = texts(
  {
    title: 'Why the city is hotter: physics',
    bridge: 'The “lack of greenery” above and the sealed ground here are the same surfaces seen two ways: where the ground is sealed, nothing grows.',
    lead: (warm: string | null, warmBy: string, cool: string | null, coolBy: string) =>
      [warm && `Heats the most: ${warm.toLowerCase()}, ${warmBy}`, cool && `cools the most: ${cool.toLowerCase()}, ${coolBy}`].filter(Boolean).join('; ') + '.',
    intro: (city: string, observed: string, topIsMedian: boolean) =>
      `The physics works with averages, so here the surface inside ${city} is ${observed} warmer than the ring around it; the figure at the top is ${topIsMedian ? 'a median' : 'an average too, over the same cells'}. ` +
      'The energy-balance model splits this by physical factor (Landsat, about 11:00):',
    axisCools: '← cools',
    axisWarms: 'warms →',
    sign: `Each bar: surface temperature as it is minus with that factor set to the ring's value, averaged over every order (Shapley). Positive${NBSP}=${NBSP}warms.`,
    factors: 'All factors together',
    other: 'Other',
    observed: 'Observed by Landsat',
    otherOpen: 'How Other is computed',
    otherSum: (observed: string, factors: string, other: string) => `${observed} observed − ${factors} from the factors = ${other}.`,
    otherGap: (gap: string) => `${gap}: where the model misses the satellite (observed contrast minus modelled).`,
    otherReference: (value: string) =>
      `${value}: what stays with every factor at the ring's value — air temperature by height, emissivity, natural albedos. They belong to no factor.`,
    otherNot: 'It is a remainder of the accounting, not a heat source of its own.',
    storageNote: 'Zero by day: roofs, roads and soil store heat in the city and in the ring by the same rules. The stored heat comes back at night, which Landsat does not see.',
    missingTitle: 'Not split out here',
    missing: [
      { name: 'Aerosols', why: 'already inside the ERA5 sunlight; there is no separate radiative link to turn dust into degrees.' },
      { name: 'Night', why: 'Landsat passes at about 11:00; the night heat island is shown from MODIS, without a physics split.' },
      { name: 'Traffic and industry apart', why: 'human-made heat comes as one 1 km estimate (AH4GUC), not by source.' },
    ],
    checksTitle: 'Three checks, kept apart',
    closure: 'Energy balance closes',
    closureValue: (share: string) => `in ${share}% of cells, |F| < 0.1 W/m²`,
    fit: 'Model against the satellite',
    fitValue: (r2: string, mae: string, bias: string) => `R² ${r2}, mean error ${mae}, bias ${bias}, on held-out blocks`,
    remainder: 'Left unexplained (Other)',
    noPhysics: (city: string) =>
      `The physics model is published for Tashkent only: for ${city} it has not been fitted, or did not reach R²${NBSP}0.4 on held-out blocks. The causes above come from the statistical model.`,
    estimate: 'Model-attributed contributions, not measurements.',
    range: (low: string, high: string) => `range ${low} to ${high}`,
    rangeNote: (refits: number, low: number, high: number) =>
      `Whiskers: ${low}–${high}${NBSP}% over ${refits} refits of the parameters on resampled 2${NBSP}km blocks. Input uncertainty (albedo, surface fractions, weather) is not sampled, so they are too narrow.`,
    rangeOutside: 'An estimate outside its whisker: the fit on all cells landed where no refit did.',
    rangeOtherDropped: 'Other has no whisker while factors are left out: its range was computed without them.',
  },
  {
    title: 'Почему в городе жарче: физика',
    bridge: '«Нехватка зелени» выше и запечатанная земля здесь — одни и те же поверхности с двух сторон: где земля запечатана, ничего не растёт.',
    lead: (warm, warmBy, cool, coolBy) =>
      [warm && `Сильнее всего греет ${warm.toLowerCase()}, ${warmBy}`, cool && `охлаждает ${cool.toLowerCase()}, ${coolBy}`].filter(Boolean).join('; ') + '.',
    intro: (city, observed, topIsMedian) =>
      `Физика считает по средним, поэтому здесь поверхность в черте ${genitive(city)} на ${observed} теплее кольца; цифра вверху — ${topIsMedian ? 'медиана' : 'тоже среднее, по тем же клеткам'}. ` +
      'Модель энергобаланса делит эту разницу по физическим факторам (Landsat, около 11:00):',
    axisCools: '← охлаждает',
    axisWarms: 'греет →',
    sign: `Каждый столбик: температура поверхности как есть минус с этим фактором, выставленным как в кольце, в среднем по всем порядкам (Шепли). Плюс${NBSP}=${NBSP}греет.`,
    factors: 'Все факторы вместе',
    other: 'Прочее',
    observed: 'Наблюдает Landsat',
    otherOpen: 'Как считается «Прочее»',
    otherSum: (observed, factors, other) => `${observed} наблюдение − ${factors} от факторов = ${other}.`,
    otherGap: (gap) => `${gap}: где модель расходится со спутником (наблюдаемый контраст минус модельный).`,
    otherReference: (value) =>
      `${value}: что остаётся, когда все факторы как в кольце, — температура воздуха по высоте, излучательная способность, альбедо природных поверхностей. Ни к одному фактору они не отнесены.`,
    otherNot: 'Это остаток учёта, а не отдельный источник тепла.',
    storageNote: 'Днём ноль: крыши, дороги и почва копят тепло в городе и в кольце по одним правилам. Накопленное возвращается ночью, а ночью Landsat не снимает.',
    missingTitle: 'Отдельно не выделено',
    missing: [
      { name: 'Аэрозоли', why: 'уже внутри солнечной радиации ERA5; отдельной радиационной связи, чтобы перевести пыль в градусы, нет.' },
      { name: 'Ночь', why: 'Landsat пролетает около 11:00; ночной остров тепла показан по MODIS, без физического разбора.' },
      { name: 'Транспорт и промышленность порознь', why: 'антропогенное тепло — одна оценка 1 км (AH4GUC), без деления по источникам.' },
    ],
    checksTitle: 'Три проверки, не смешиваются',
    closure: 'Энергобаланс сходится',
    closureValue: (share) => `в ${share} % участков, |F| < 0,1 Вт/м²`,
    fit: 'Модель против спутника',
    fitValue: (r2, mae, bias) => `R² ${r2}, средняя ошибка ${mae}, смещение ${bias}, на отложенных блоках`,
    remainder: 'Осталось необъяснённым («Прочее»)',
    noPhysics: (city) =>
      `Физическая модель опубликована только для Ташкента: для ${genitive(city)} она не подгонялась или не дала R²${NBSP}0,4 на отложенных блоках. Причины выше — по статистической модели.`,
    estimate: 'Вклады, приписанные моделью, а не измерения.',
    range: (low, high) => `разброс от ${low} до ${high}`,
    rangeNote: (refits, low, high) =>
      `Усы: ${low}–${high}${NBSP}% по ${refits} переподгонкам параметров на перевыбранных блоках 2${NBSP}км. Неопределённость входных данных (альбедо, доли поверхностей, погода) не учтена, поэтому усы слишком узкие.`,
    rangeOutside: 'Оценка вне своего уса: подгонка по всем участкам попала туда, куда не попала ни одна переподгонка.',
    rangeOtherDropped: 'У «Прочего» нет уса, пока часть факторов исключена: его разброс считался без них.',
  },
);
